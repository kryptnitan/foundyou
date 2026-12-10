/**
 * Redis Lua scripts. Each runs atomically on the Redis server, so two people
 * can never be paired with the same partner (CLAUDE.md rule 8).
 * The matching rules MUST mirror src/server/match/scoring.ts — the contract
 * tests in tests/unit/match-store.test.ts run the same cases against both.
 * All keys are passed in KEYS (works on Upstash and plain Redis).
 */

const helpers = `
local function contains(list, x)
  for _, v in ipairs(list) do if v == x then return true end end
  return false
end
local function overlap(a, b)
  local n = 0
  for _, v in ipairs(a) do if contains(b, v) then n = n + 1 end end
  return n
end
local function pairkey(x, y) if x < y then return x .. '|' .. y else return y .. '|' .. x end end
`;

/** KEYS: queueFriends, queueDating, queueTalk, tickets, seen. ARGV: userId, mode, ticketJson, now */
export const ENQUEUE = `
local uid, mode, ticket, now = ARGV[1], ARGV[2], ARGV[3], tonumber(ARGV[4])
local modes = { 'friends', 'dating', 'talk' }
for i, m in ipairs(modes) do
  if m == mode then
    redis.call('ZADD', KEYS[i], 'NX', now, uid) -- NX: re-enqueueing keeps your place in line
  else
    redis.call('ZREM', KEYS[i], uid)
  end
end
redis.call('HSET', KEYS[4], uid, ticket)
redis.call('HSET', KEYS[5], uid, now)
return 1
`;

/**
 * KEYS: queue, tickets, seen, avoid, sessions, active
 * ARGV: userId, sessionId, now, relaxAfterMs, staleMs, mode
 * Returns the session JSON, or false.
 */
export const TRY_MATCH = `${helpers}
local uid, sid, now = ARGV[1], ARGV[2], tonumber(ARGV[3])
local relax, stale, mode = tonumber(ARGV[4]), tonumber(ARGV[5]), ARGV[6]
local Q, T, SEEN, AVOID, SESS, ACTIVE = KEYS[1], KEYS[2], KEYS[3], KEYS[4], KEYS[5], KEYS[6]

local cur = redis.call('HGET', ACTIVE, uid)
if cur then
  local rec = redis.call('HGET', SESS, cur)
  if rec then return rec end
end
local myJoined = redis.call('ZSCORE', Q, uid)
local myRaw = redis.call('HGET', T, uid)
if not myJoined or not myRaw then return false end
local me = cjson.decode(myRaw)
myJoined = tonumber(myJoined)
redis.call('ZREMRANGEBYSCORE', AVOID, '-inf', now)

local function blank(t) return #t.interests == 0 and #t.languages == 0 end
local function datingOk(a, b)
  local aWants = #a.seeking == 0 or contains(a.seeking, b.gender)
  local bWants = #b.seeking == 0 or contains(b.seeking, a.gender)
  local ages = b.age >= a.ageMin and b.age <= a.ageMax and a.age >= b.ageMin and a.age <= b.ageMax
  return aWants and bWants and ages
end

local cands = redis.call('ZRANGE', Q, 0, 99, 'WITHSCORES')
local best, bestScore = nil, -1
for i = 1, #cands, 2 do
  local c, joined = cands[i], tonumber(cands[i + 1])
  if c ~= uid then
    local seen = tonumber(redis.call('HGET', SEEN, c))
    local raw = redis.call('HGET', T, c)
    if (not seen) or (now - seen > stale) or (not raw) or redis.call('HEXISTS', ACTIVE, c) == 1 then
      redis.call('ZREM', Q, c)
      redis.call('HDEL', T, c)
    elseif not redis.call('ZSCORE', AVOID, pairkey(uid, c)) then
      local t = cjson.decode(raw)
      local ok = true
      if mode == 'dating' and not datingOk(me, t) then ok = false end
      local score = overlap(me.interests, t.interests) + 2 * overlap(me.languages, t.languages)
      if ok then
        local relaxed = (now - myJoined >= relax) or (now - joined >= relax)
        if not relaxed and not blank(me) and not blank(t) and score <= 0 then ok = false end
      end
      if ok and score > bestScore then best, bestScore = c, score end
    end
  end
end
if not best then return false end

redis.call('ZREM', Q, uid, best)
redis.call('HDEL', T, uid, best)
local rec = cjson.encode({ id = sid, mode = mode, a = best, b = uid, startedAt = now })
redis.call('HSET', SESS, sid, rec)
redis.call('HSET', ACTIVE, uid, sid, best, sid)
return rec
`;

/**
 * KEYS: sessions, active, avoid, messages, reactions
 * ARGV: sessionId, userId, now, avoidMs
 */
export const END_SESSION = `${helpers}
local sid, uid, now, avoidMs = ARGV[1], ARGV[2], tonumber(ARGV[3]), tonumber(ARGV[4])
local raw = redis.call('HGET', KEYS[1], sid)
if not raw then return false end
local rec = cjson.decode(raw)
if rec.a ~= uid and rec.b ~= uid then return false end
redis.call('HDEL', KEYS[1], sid)
for _, u in ipairs({ rec.a, rec.b }) do
  if redis.call('HGET', KEYS[2], u) == sid then redis.call('HDEL', KEYS[2], u) end
end
redis.call('ZADD', KEYS[3], now + avoidMs, pairkey(rec.a, rec.b))
redis.call('DEL', KEYS[4], KEYS[5]) -- ephemeral: message content is gone for good
return raw
`;

/** KEYS: sessions, messages, reactions. ARGV: sessionId, msgJson, ttlSeconds, maxMessages */
export const APPEND_MESSAGE = `
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then return 0 end
redis.call('RPUSH', KEYS[2], ARGV[2])
redis.call('LTRIM', KEYS[2], -tonumber(ARGV[4]), -1)
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[3]))
if redis.call('EXISTS', KEYS[3]) == 1 then redis.call('EXPIRE', KEYS[3], tonumber(ARGV[3])) end
return 1
`;

/** KEYS: sessions, reactions. ARGV: sessionId, field, emoji ('' = remove), ttlSeconds */
export const REACT = `
if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then return 0 end
if ARGV[3] == '' then redis.call('HDEL', KEYS[2], ARGV[2]) else redis.call('HSET', KEYS[2], ARGV[2], ARGV[3]) end
redis.call('EXPIRE', KEYS[2], tonumber(ARGV[4]))
return 1
`;
