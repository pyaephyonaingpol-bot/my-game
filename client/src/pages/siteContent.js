import { PATHS } from '../lib/nav.js';

export const BRAND = 'Game Platform';
export const SUPPORT_EMAIL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPPORT_EMAIL) || '';

export const LEGAL_PAGES = {
  about: {
    path: PATHS.about,
    kicker: 'About',
    kickerMy: 'အကြောင်း',
    title: 'A table for Shan Koe Mee, poker, and Ludo',
    titleMy: 'ရွှေကိုးမီး၊ ဖဲကြီး၊ လူဒို တစ်နေရာတည်း',
    intro:
      'Game Platform is a real-time multiplayer club: squeeze Shan Koe Mee versus the bank, Texas Hold’em, and classic Ludo. Sign in with Google to keep your name, chips, and history.',
    introMy:
      'ဤပလက်ဖောင်းသည် အချိန်နှင့်တပြေးညီ ကစားသည့် ကလပ်ဖြစ်သည်။ Google ဖြင့် ဝင်ရောက်ပြီး အမည်၊ ချစ်ပ်နှင့် မှတ်တမ်းကို သိမ်းထားနိုင်သည်။',
    sections: [
      {
        heading: 'What you can play',
        headingMy: 'ကစားနိုင်သောဂိမ်းများ',
        body: 'Shan Koe Mee with a 5-round bank, natural 8/9, suit ranking, and squeeze peek. Texas Hold’em with fold / check / call / raise. Ludo with capture, safe zones, and a race home.',
      },
      {
        heading: '18+ only',
        headingMy: 'အသက် ၁၈ နှစ်နှင့်အထက်သာ',
        body: 'You must confirm you are 18 or older before signing in or joining a table. This is entertainment for adults. Follow the laws where you live.',
      },
      {
        heading: 'Accounts',
        headingMy: 'အကောင့်',
        body: 'Google Sign-In creates a profile for display name, chip balance, and recent hands. You can read tables from the lobby after authorization.',
      },
    ],
  },
  faq: {
    path: PATHS.faq,
    kicker: 'FAQ',
    kickerMy: 'မေးလေ့ရှိသည်များ',
    title: 'Questions players ask first',
    titleMy: 'ကစားသမားများ မေးလေ့ရှိသော မေးခွန်းများ',
    intro: 'Short answers for sign-in, 18+, tables, and reconnecting. Open Support if something still looks wrong.',
    introMy: 'ဝင်ရောက်ခြင်း၊ ၁၈+၊ စားပွဲနှင့် ပြန်ချိတ်ခြင်းအတွက် အကျဉ်းချုပ်ဖြစ်သည်။',
    faqs: [
      {
        q: 'Why do I have to confirm I am 18+?',
        qMy: 'ဘာကြောင့် ၁၈ နှစ်ပြည့်ကြောင်း အတည်ပြုရသနည်း။',
        a: 'This club is for adults. You cannot sign in or sit at a table until you confirm you are 18 or older and accept the Terms, Privacy Policy, and responsible-play rules.',
      },
      {
        q: 'How do I sign in?',
        qMy: 'ဘယ်လို ဝင်ရမလဲ။',
        a: 'Use Sign Up / Sign In with Google on the login page. We never see your Google password. Chips and history attach to that account.',
      },
      {
        q: 'Can I play if Google is not configured yet?',
        qMy: 'Google မချိတ်ရသေးရင် ကစားလို့ရသလား။',
        a: 'On demo servers without Google keys you may continue as a guest after 18+ authorization. Production clubs require Google.',
      },
      {
        q: 'How does Shan Koe Mee work here?',
        qMy: 'ရွှေကိုးမီး ဘယ်လိုကစားသလဲ။',
        a: 'Play versus the bank for five showdowns, then the bank rotates. Natural 8/9 with two cards is claimed on Finish. Hit declines that auto-win. Squeeze the stacked peek to reveal cards yourself.',
      },
      {
        q: 'How do I reconnect if I drop?',
        qMy: 'လိုင်းပြတ်ရင် ဘယ်လိုပြန်ဝင်မလဲ။',
        a: 'Your seat is held for a few minutes. Reopen the site with the same Google account (or the same guest name on a demo) and you should land back at the table.',
      },
      {
        q: 'Is this real-money gambling?',
        qMy: 'ငွေသားလောင်းကစားလား။',
        a: 'Chip balances are club credits on your profile. You must follow local law. If real-value deposits are enabled by the operator, 18+ and the Terms still apply. Play only what you can afford to lose.',
      },
      {
        q: 'How do I get help?',
        qMy: 'အကူအညီ ဘယ်လိုတောင်းမလဲ။',
        a: 'Open Support, pick a topic, and send a short report. Never share passwords, Google codes, or wallet seeds.',
      },
    ],
  },
  terms: {
    path: PATHS.terms,
    kicker: 'Terms of Service',
    kickerMy: 'အသုံးပြုမှု စည်းကမ်းချက်များ',
    title: 'Rules for using Game Platform',
    titleMy: 'Game Platform သုံးရန် စည်းကမ်း',
    intro: 'By confirming 18+ and signing in, you agree to these terms. If you do not agree, do not use the club.',
    introMy: '၁၈+ အတည်ပြုပြီး ဝင်ရောက်ခြင်းသည် ဤစည်းကမ်းများကို လက်ခံခြင်းဖြစ်သည်။',
    sections: [
      {
        heading: '1. Eligibility',
        headingMy: '၁။ အရည်အချင်း',
        body: 'You must be at least 18 years old and legally allowed to use online card and board clubs where you live. We may suspend accounts that fail this requirement.',
      },
      {
        heading: '2. Account',
        headingMy: '၂။ အကောင့်',
        body: 'You are responsible for activity on your Google sign-in. Do not share your account. One person per seat. Bots and multi-accounting to abuse tables are not allowed.',
      },
      {
        heading: '3. Tables and house rules',
        headingMy: '၃။ စားပွဲစည်းကမ်း',
        body: 'Each game follows the on-table rules (Shan Koe Mee bank rotation, poker betting rounds, Ludo capture and home). The current table state shown by the server is the source of truth.',
      },
      {
        heading: '4. Chips and credits',
        headingMy: '၄။ ချစ်ပ်',
        body: 'Profile chips are club credits for play. They are not a bank deposit, salary, or investment. The operator may reset, freeze, or reverse credits in case of error, abuse, or legal request.',
      },
      {
        heading: '5. Fair play',
        headingMy: '၅။ တရားမျှတစွာ ကစားခြင်း',
        body: 'No collusion, seat farming, exploiting disconnects, or harassment. We may remove players and void affected rounds.',
      },
      {
        heading: '6. Availability',
        headingMy: '၆။ ရရှိနိုင်မှု',
        body: 'Tables are provided as-is. Disconnects, maintenance, and bugs can happen. Rejoin when you can; we do not guarantee uninterrupted play or specific outcomes.',
      },
      {
        heading: '7. Termination',
        headingMy: '၇။ ရပ်ဆိုင်းခြင်း',
        body: 'You may stop using the club at any time. We may suspend access for terms breaches, underage use, or risk to other players.',
      },
      {
        heading: '8. Liability',
        headingMy: '၈။ တာဝန်ကန့်သတ်ချက်',
        body: 'To the extent allowed by law, the club is not liable for lost chips, lost time, or indirect damages from using the tables.',
      },
      {
        heading: '9. Changes',
        headingMy: '၉။ ပြောင်းလဲမှု',
        body: 'We may update these terms. Continued use after an update means you accept the new terms. The date below is the latest revision.',
      },
    ],
    revised: '17 September 2026',
  },
  privacy: {
    path: PATHS.privacy,
    kicker: 'Privacy Policy',
    kickerMy: 'ကိုယ်ရေးအချက်အလက် မူဝါဒ',
    title: 'How we handle your data',
    titleMy: 'သင့်အချက်အလက်ကို ဘယ်လိုကိုင်တွယ်သလဲ',
    intro: 'We collect only what is needed to sign you in, seat you at a table, and keep a fair chip ledger.',
    introMy: 'ဝင်ရောက်ခြင်း၊ စားပွဲထိုင်ခြင်းနှင့် ချစ်ပ်စာရင်းအတွက် လိုအပ်သည်များကိုသာ စုသည်။',
    sections: [
      {
        heading: 'What we collect',
        headingMy: 'ဘာတွေ စုသလဲ',
        body: 'Google account id, name, email, and avatar if Google sends them. Profile chips, games played, and a short history. Room membership so you can rejoin. Technical logs such as connection errors.',
      },
      {
        heading: 'What we do not collect',
        headingMy: 'ဘာတွေ မစုသလဲ',
        body: 'We never ask for your Google password. Do not paste wallet seeds, private keys, or one-time codes into chat or support forms.',
      },
      {
        heading: 'How we use it',
        headingMy: 'ဘယ်လိုသုံးသလဲ',
        body: 'To authenticate you, show your seat, sync room presence, and operate the club. We do not sell your profile. Hosting providers (for example Supabase and the game server) process data to provide the service.',
      },
      {
        heading: 'Cookies and local storage',
        headingMy: 'Cookie နှင့် စက်တွင်းသိမ်းဆည်းမှု',
        body: 'We store session tokens, 18+ authorization, mute preference, and a last room id on your device so reconnect works. Clearing site data signs you out and resets the age gate.',
      },
      {
        heading: 'Retention and your choices',
        headingMy: 'ထားရှိမှုနှင့် သင့်ရွေးချယ်ခွင့်',
        body: 'Sign out from the lobby to end the session on this browser. To delete a profile, contact Support from the same Google account. We may keep limited records if needed for security or law.',
      },
    ],
    revised: '17 September 2026',
  },
  support: {
    path: PATHS.support,
    kicker: 'Support',
    kickerMy: 'အကူအညီ',
    title: 'Get help without sharing secrets',
    titleMy: 'လျှို့ဝှက်ချက် မပေးဘဲ အကူအညီယူပါ',
    intro: 'Tell us the game, what you tapped, and what you expected. Never send passwords, Google codes, or seed phrases.',
    introMy: 'ဂိမ်းအမည်၊ နှိပ်ခဲ့သည်များနှင့် ဖြစ်သင့်သည်ကို ရေးပါ။ စကားဝှက် သို့မဟုတ် seed ကို မပို့ပါနှင့်။',
    topics: [
      { id: 'account', label: 'Account / Google sign-in', labelMy: 'အကောင့် / Google' },
      { id: 'table', label: 'Table or rules', labelMy: 'စားပွဲ / စည်းကမ်း' },
      { id: 'skm', label: 'Shan Koe Mee peek or bank', labelMy: 'ရွှေကိုးမီး' },
      { id: 'poker', label: 'Poker betting', labelMy: 'ဖဲကြီး' },
      { id: 'ludo', label: 'Ludo move / dice', labelMy: 'လူဒို' },
      { id: 'chips', label: 'Chips or history', labelMy: 'ချစ်ပ် / မှတ်တမ်း' },
      { id: 'other', label: 'Something else', labelMy: 'အခြား' },
    ],
    sections: [
      {
        heading: 'Before you write',
        headingMy: 'မရေးခင်',
        body: 'Reload once, check you are 18+ authorized, and try the same Google account. If you were in a room, include the room name.',
      },
      {
        heading: 'Safety',
        headingMy: 'လုံခြုံရေး',
        body: 'Staff will never ask for your password or recovery phrase. If someone does, leave the table and report it here.',
      },
    ],
  },
  'responsible-gaming': {
    path: PATHS.responsible,
    kicker: 'Responsible play',
    kickerMy: 'တာဝန်ရှိစွာ ကစားခြင်း',
    title: '18+ entertainment, not a way to make a living',
    titleMy: '၁၈+ ဖျော်ဖြေရေး — အသက်မွေးဝမ်းကြောင်း မဟုတ်',
    intro: 'Play for fun. Stop if it stops being fun. You must be 18 or older.',
    introMy: 'ပျော်ရန်သာ ကစားပါ။ ပျော်မှု မရှိတော့ရင် ရပ်ပါ။ အသက် ၁၈ နှစ်နှင့်အထက်သာ။',
    sections: [
      {
        heading: 'Age',
        headingMy: 'အသက်',
        body: 'Under-18 players are not allowed. If you confirmed 18+ by mistake, sign out and stop using the club.',
      },
      {
        heading: 'Limits',
        headingMy: 'ကန့်သတ်ချက်',
        body: 'Set a time and chip limit before you sit. Do not chase losses. Take breaks. Do not play if you are angry, drunk, or using money you need for rent, food, or family.',
      },
      {
        heading: 'If play feels like a problem',
        headingMy: 'ကစားခြင်းက ပြဿနာဖြစ်လာရင်',
        body: 'Step away. Talk to someone you trust. In regions where it applies, organisations such as BeGambleAware (begambleaware.org) publish self-help tools. Local law always comes first.',
      },
    ],
  },
};

export const AGE_COPY = {
  badge: '18+',
  headline: 'Adults only',
  headlineMy: 'အသက် ၁၈ နှစ်နှင့်အထက်သာ',
  body: 'Confirm your age, accept the club rules, then sign in. Tables stay behind this gate.',
  bodyMy: 'အသက်အတည်ပြုပြီး စည်းကမ်းလက်ခံမှ ဝင်ရောက်ပါ။ စားပွဲများကို ဤအဆင့်နောက်တွင်သာ ဖွင့်သည်။',
  adult: 'I am 18 or older',
  adultMy: 'ကျွန်ုပ် အသက် ၁၈ နှစ်ပြည့်ပြီး',
  minor: 'I am under 18',
  minorMy: 'ကျွန်ုပ် အသက် ၁၈ နှစ်မပြည့်သေး',
  blockedTitle: 'You cannot enter',
  blockedTitleMy: 'ဝင်ခွင့်မရှိပါ',
  blocked:
    'This club is only for players 18 years or older. You can still read About, FAQ, and Support.',
  blockedMy:
    'ဤကလပ်ကို အသက် ၁၈ နှစ်နှင့်အထက်သာ ဝင်ခွင့်ရှိသည်။ About, FAQ, Support ကို ဖတ်နိုင်သည်။',
  terms: 'I agree to the Terms of Service',
  termsMy: 'အသုံးပြုမှု စည်းကမ်းချက်များကို လက်ခံသည်',
  privacy: 'I agree to the Privacy Policy',
  privacyMy: 'ကိုယ်ရေးအချက်အလက် မူဝါဒကို လက်ခံသည်',
  conduct: 'I understand this is 18+ play and I will play responsibly',
  conductMy: '၁၈+ ကစားခြင်းဖြစ်ကြောင်း နားလည်ပြီး တာဝန်ရှိစွာ ကစားမည်',
};
