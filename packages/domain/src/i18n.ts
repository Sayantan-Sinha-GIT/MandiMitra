export type SupportedLocale = 'en' | 'hi' | 'bn';

export const STRING_CATALOGS = {
  en: {
    localeName: 'English',
    appName: 'MandiMitra',
    tagline: 'Direct harvest auctions, fair mandi intelligence, and pooled farm-to-market freight.',
    nav: {
      auctions: 'Auctions',
      prices: 'Mandi Prices',
      logistics: 'Load Pooling',
      deals: 'Deals',
      mobile: 'Mobile App',
      signIn: 'Sign In',
      account: 'Account',
      console: 'Console',
    },
    nonEscrowDisclosure:
      'MandiMitra transparently displays whether a deal uses gateway-protected settlement or direct off-platform UPI/bank settlement before confirmation.',
    antiSnipeNotice:
      'Anti-sniping active: bids placed in the closing window extend the auction clock automatically so every buyer gets a fair turn.',
    dataFreshnessNotice:
      'Fair price bands blend Agmarknet wholesale records with verified platform deals using explainable moving averages and percentiles.',
    roles: {
      farmer: 'Farmer / FPO',
      buyer: 'Buyer / Trader',
      transporter: 'Transporter',
      admin: 'Admin / Moderator',
    },
    saleModes: {
      open_auction: 'Open Auction',
      fixed_price: 'Fixed Price',
      make_offer: 'Make an Offer',
    },
  },
  hi: {
    localeName: 'हिन्दी',
    appName: 'मंडीमित्र',
    tagline: 'सीधी फसल नीलामी, पारदर्शी मंडी भाव और साझा फार्म-से-मंडी माल ढुलाई।',
    nav: {
      auctions: 'नीलामी',
      prices: 'मंडी भाव',
      logistics: 'साझा ढुलाई',
      deals: 'सौदे',
      mobile: 'मोबाइल ऐप',
      signIn: 'लॉग इन',
      account: 'खाता',
      console: 'कंसोल',
    },
    nonEscrowDisclosure:
      'सौदा पक्का करने से पहले मंडीमित्र स्पष्ट रूप से दिखाता है कि भुगतान गेटवे-संरक्षित है या सीधे UPI/बैंक द्वारा होगा।',
    antiSnipeNotice:
      'एंटी-स्नाइपिंग सक्रिय: अंतिम समय में बोली लगने पर नीलामी की समय-सीमा स्वतः बढ़ जाती है।',
    dataFreshnessNotice:
      'उचित मूल्य सीमा Agmarknet रिकॉर्ड और सत्यापित सौदों के चलती औसत (SMA) व प्रतिशतक से निकाली जाती है।',
    roles: {
      farmer: 'किसान / FPO',
      buyer: 'खरीदार / व्यापारी',
      transporter: 'ट्रांसपोर्टर',
      admin: 'एडमिन / मॉडरेटर',
    },
    saleModes: {
      open_auction: 'खुली नीलामी',
      fixed_price: 'निश्चित मूल्य',
      make_offer: 'प्रस्ताव भेजें',
    },
  },
  bn: {
    localeName: 'বাংলা',
    appName: 'মান্ডিমিত্র',
    tagline: 'সরাসরি ফসল নিলাম, ন্যায্য বাজার দর এবং যৌথ পরিবহন ব্যবস্থা।',
    nav: {
      auctions: 'নিলাম',
      prices: 'মান্ডি দর',
      logistics: 'যৌথ পরিবহন',
      deals: 'চুক্তি',
      mobile: 'মোবাইল অ্যাপ',
      signIn: 'সাইন ইন',
      account: 'অ্যাকাউন্ট',
      console: 'কনসোল',
    },
    nonEscrowDisclosure:
      'চুক্তি নিশ্চিত করার আগে পেমেন্ট গেটওয়ে-সুরক্ষিত না সরাসরি UPI/ব্যাংক সেটেলমেন্ট তা স্পষ্টভাবে দেখানো হয়।',
    antiSnipeNotice:
      'অ্যান্টি-স্নাইপিং সক্রিয়: শেষ মুহূর্তে বিড করলে নিলামের সময় স্বয়ংক্রিয়ভাবে বাড়ে।',
    dataFreshnessNotice:
      'ন্যায্য দরের পরিসর Agmarknet তথ্য এবং যাচাইকৃত লেনদেনের মুভিং এভারেজ ও পারসেন্টাইল থেকে গণনা করা হয়।',
    roles: {
      farmer: 'কৃষক / FPO',
      buyer: 'ক্রেতা / ব্যবসায়ী',
      transporter: 'ট্রান্সপোর্টার',
      admin: 'অ্যাডমিন / মডারেটর',
    },
    saleModes: {
      open_auction: 'খোলা নিলাম',
      fixed_price: 'নির্ধারিত দাম',
      make_offer: 'প্রস্তাব দিন',
    },
  },
} as const;

export type StringCatalog = (typeof STRING_CATALOGS)['en'];

export function getStrings(locale: SupportedLocale = 'en') {
  return STRING_CATALOGS[locale] ?? STRING_CATALOGS.en;
}
