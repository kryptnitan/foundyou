/**
 * Legal pages — plain-English starting drafts written to match how FoundYou actually works.
 * English only for now (shown to every locale). Have them reviewed by a lawyer before scaling.
 */
export type LegalDoc = { title: string; updated: string; sections: { h: string; p: string[] }[] };

const contact = () => process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "the support contact on our website";

export const LEGAL: Record<"terms" | "privacy" | "guidelines", () => LegalDoc> = {
  terms: () => ({
    title: "Terms of Use",
    updated: "10 December 2026",
    sections: [
      { h: "Who can use FoundYou", p: ["You must be at least 18 years old. By creating an account you confirm that you are 18 or older and that the date of birth you give is true. We remove accounts that belong to anyone under 18."] },
      { h: "Your account", p: ["Keep your password private. You're responsible for what happens on your account. Usernames that impersonate others, or that are offensive, may be changed or removed."] },
      { h: "How chats work", p: ["Random chats are temporary. Unless both people tap Keep, a random chat is deleted when it ends. If both people tap Keep, the chat is saved and becomes a private conversation between the two of you, until either of you removes the connection."] },
      { h: "Your behaviour", p: ["Follow our Community Guidelines. Don't harass, threaten, scam or exploit anyone, don't share other people's private information, and don't use FoundYou for anything illegal. We may suspend or ban accounts that break these rules, with or without notice."] },
      { h: "Meeting people", p: ["People on FoundYou are strangers. We don't run background checks. Be careful about sharing personal details, never send money to someone you met here, and meet in public if you ever meet in person."] },
      { h: "The service", p: ["FoundYou is provided as it is, and may change or be unavailable at times. To the extent the law allows, we aren't liable for what other users say or do."] },
      { h: "Ending your account", p: [`You can stop using FoundYou at any time. To delete your account and data, contact ${contact()}.`] },
      { h: "Changes", p: ["We may update these terms. If the changes are important, we'll let you know in the app."] },
    ],
  }),
  privacy: () => ({
    title: "Privacy Policy",
    updated: "10 December 2026",
    sections: [
      { h: "What we collect", p: ["Your username, password (stored securely, never readable by us), date of birth, and an email address only if you choose to add one. Your profile details (avatar, bio, interests, languages, country) if you add them. Optional dating preferences (your gender, who you'd like to meet, age range)."] },
      { h: "What other people see", p: ["Chat partners see your username, avatar, bio, interests, languages and country if you've added them. Nobody sees your date of birth, email, or dating preferences. You can hide your online status in your profile."] },
      { h: "Random chats are deleted", p: ["Messages in a random chat are kept only temporarily while the chat is happening and are deleted when it ends, unless both of you tap Keep. If only one person tapped Keep, the chat is held for up to 10 minutes so the other person can decide, then deleted. We keep a record that a chat happened (who, which mode, when) but not what was said."] },
      { h: "Kept chats", p: ["If you both keep a chat, the messages are stored so you can continue talking. They're visible only to the two of you. If either of you removes the connection, the conversation is hidden from both of you."] },
      { h: "How we use your data", p: ["To run FoundYou: match you with people, deliver messages, keep you signed in, prevent abuse, and understand overall usage through totals (for example, how many people signed up today). Our admins can see account information and totals. They cannot see your date of birth or read random chats."] },
      { h: "Who we share it with", p: ["We use trusted providers to host the app and its data (Vercel, Supabase, Upstash). We don't sell your data and we don't show ads based on it."] },
      { h: "Your choices", p: [`You can edit your profile at any time. To get a copy of your data or delete your account, contact ${contact()}.`] },
    ],
  }),
  guidelines: () => ({
    title: "Community Guidelines",
    updated: "10 December 2026",
    sections: [
      { h: "Be kind", p: ["Everyone here is a stranger to someone. Treat people the way you'd want to be treated. If a chat isn't working, just tap Next."] },
      { h: "18+ only", p: ["FoundYou is for adults. Never pretend to be someone else's age, and leave any chat where someone says they're under 18."] },
      { h: "Respect no", p: ["No harassment, hate, threats, or pressuring anyone. In Dating mode, flirting is fine. Unwanted sexual messages are not."] },
      { h: "No scams or spam", p: ["Don't ask for money, crypto, gift cards or account details, and don't promote anything. Never send money to someone you met here."] },
      { h: "Protect privacy", p: ["Don't share other people's personal information or photos. Think twice before sharing your own phone number or address."] },
      { h: "What happens if you break the rules", p: ["Accounts that break these guidelines can be suspended or permanently banned."] },
    ],
  }),
};
