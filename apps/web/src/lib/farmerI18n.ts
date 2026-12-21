export type FarmerLanguage = 'en' | 'te' | 'hi';

export interface FarmerCopy {
  badge: string;
  welcome: string;
  subtitle: string;
  verificationLabel: string;
  statusPending: string;
  statusApproved: string;
  statusRejected: string;
  tabs: {
    products: string;
    orders: string;
    profile: string;
  };
  kpis: {
    products: string;
    orders: string;
    totalEarnings: string;
    deliveredEarnings: string;
  };
  productForm: {
    heading: string;
    note: string;
    category: string;
    name: string;
    unitQty: string;
    unitType: string;
    purchasePrice: string;
    stock: string;
    submit: string;
  };
  stockActions: {
    stockLabel: string;
    add5: string;
    sub5: string;
    markEmpty: string;
    awaitingAdmin: string;
  };
  ordersSection: {
    heading: string;
    empty: string;
    earningLabel: string;
  };
  profileSection: {
    heading: string;
    fullName: string;
    phone: string;
    farmName: string;
    farmLocation: string;
    city: string;
    language: string;
    save: string;
    savedMsg: string;
  };
}

export const FARMER_COPY: Record<FarmerLanguage, FarmerCopy> = {
  en: {
    badge: 'Farmer Portal',
    welcome: 'Welcome to Smart Dairy Farmer Portal',
    subtitle: 'Manage your daily farm supply, check incoming orders, and track your earnings.',
    verificationLabel: 'Account Verification',
    statusPending: 'Pending Super Admin Approval — You can update your profile while waiting.',
    statusApproved: 'Approved Supplier — You can submit products and manage daily stock.',
    statusRejected: 'Verification Rejected — Please update your farm details and contact support.',
    tabs: {
      products: 'My Products & Stock',
      orders: 'Orders & Earnings',
      profile: 'Farm Profile',
    },
    kpis: {
      products: 'Supplied Products',
      orders: 'Order Line Items',
      totalEarnings: 'Total Confirmed Earnings',
      deliveredEarnings: 'Delivered Earnings',
    },
    productForm: {
      heading: 'Submit New Supply Product',
      note: 'Super Admin reviews your supply price and sets the final customer price.',
      category: 'Category',
      name: 'Product Name (e.g., Fresh Buffalo Milk)',
      unitQty: 'Pack Qty',
      unitType: 'Unit',
      purchasePrice: 'Your Supply Price (₹)',
      stock: 'Available Stock',
      submit: 'Submit for Admin Approval',
    },
    stockActions: {
      stockLabel: 'Current Stock',
      add5: '+5 Stock',
      sub5: '-5 Stock',
      markEmpty: 'Out of Stock',
      awaitingAdmin: 'Awaiting Admin Price Approval',
    },
    ordersSection: {
      heading: 'Orders Using Your Produce',
      empty: 'No customer orders for your products yet.',
      earningLabel: 'Your Payout',
    },
    profileSection: {
      heading: 'Update Farm Profile & Language',
      fullName: 'Full Name',
      phone: 'Mobile Number',
      farmName: 'Farm / Dairy Name',
      farmLocation: 'Village / Farm Address',
      city: 'Town / City',
      language: 'Preferred Language',
      save: 'Save Profile',
      savedMsg: 'Farm profile saved.',
    },
  },
  te: {
    badge: 'రైతు పోర్టల్',
    welcome: 'స్మార్ట్ డెయిరీ రైతు పోర్టల్‌కు స్వాగతం',
    subtitle: 'మీ రోజువారీ పంట/పాల సరఫరా, ఆర్డర్లు మరియు ఆదాయాన్ని సులభంగా నిర్వహించండి.',
    verificationLabel: 'ఖాతా ధృవీకరణ',
    statusPending: 'సూపర్ అడ్మిన్ ఆమోదం పెండింగ్‌లో ఉంది — మీ వివరాలు అప్‌డేట్ చేయవచ్చు.',
    statusApproved: 'ఆమోదించబడిన సరఫరాదారు — మీరు ఉత్పత్తులను జోడించి స్టాక్‌ను మార్చవచ్చు.',
    statusRejected: 'ధృవీకరణ తిరస్కరించబడింది — దయచేసి మీ ఫారమ్ వివరాలను సరిచేయండి.',
    tabs: {
      products: 'నా ఉత్పత్తులు & స్టాక్',
      orders: 'ఆర్డర్లు & ఆదాయం',
      profile: 'ఫారమ్ ప్రొఫైల్',
    },
    kpis: {
      products: 'సరఫరా ఉత్పత్తులు',
      orders: 'ఆర్డర్ ఐటెమ్స్',
      totalEarnings: 'మొత్తం ఆదాయం',
      deliveredEarnings: 'డెలివరీ అయిన ఆదాయం',
    },
    productForm: {
      heading: 'కొత్త ఉత్పత్తిని సమర్పించండి',
      note: 'మీ సరఫరా ధరను పరిశీలించి సూపర్ అడ్మిన్ తుది అమ్మకపు ధరను నిర్ణయిస్తారు.',
      category: 'వర్గం (Category)',
      name: 'ఉత్పత్తి పేరు (ఉదా: తాజా గేదె పాలు)',
      unitQty: 'పరిమాణం',
      unitType: 'యూనిట్',
      purchasePrice: 'మీ సరఫరా ధర (₹)',
      stock: 'అందుబాటులో ఉన్న స్టాక్',
      submit: 'ఆమోదం కోసం పంపండి',
    },
    stockActions: {
      stockLabel: 'ప్రస్తుత స్టాక్',
      add5: '+5 స్టాక్',
      sub5: '-5 స్టాక్',
      markEmpty: 'స్టాక్ లేదు',
      awaitingAdmin: 'అడ్మిన్ ధర ఆమోదం కోసం వేచి ఉంది',
    },
    ordersSection: {
      heading: 'మీ ఉత్పత్తులకు వచ్చిన ఆర్డర్లు',
      empty: 'మీ ఉత్పత్తులకు ఇంకా ఆర్డర్లు రాలేదు.',
      earningLabel: 'మీ ఆదాయం',
    },
    profileSection: {
      heading: 'ఫారమ్ ప్రొఫైల్ & భాష మార్చండి',
      fullName: 'పూర్తి పేరు',
      phone: 'మొబైల్ నంబర్',
      farmName: 'ఫారమ్ / డెయిరీ పేరు',
      farmLocation: 'గ్రామం / చిరునామా',
      city: 'పట్టణం / నగరం',
      language: 'ఇష్టమైన భాష',
      save: 'ప్రొఫైల్ సేవ్ చేయండి',
      savedMsg: 'ఫారమ్ ప్రొఫైల్ సేవ్ చేయబడింది.',
    },
  },
  hi: {
    badge: 'किसान पोर्टल',
    welcome: 'स्मार्ट डेयरी किसान पोर्टल में स्वागत है',
    subtitle: 'अपनी दैनिक आपूर्ति, आने वाले ऑर्डर और कमाई को आसानी से संभालें।',
    verificationLabel: 'खाता सत्यापन',
    statusPending: 'सुपर एडमिन की मंजूरी बाकी है — आप अपनी प्रोफ़ाइल अपडेट कर सकते हैं।',
    statusApproved: 'स्वीकृत आपूर्तिकर्ता — अब आप उत्पाद जोड़ सकते हैं और स्टॉक बदल सकते हैं।',
    statusRejected: 'सत्यापन अस्वीकृत — कृपया अपना फ़ार्म विवरण अपडेट करें।',
    tabs: {
      products: 'मेरे उत्पाद और स्टॉक',
      orders: 'ऑर्डर और कमाई',
      profile: 'फ़ार्म प्रोफ़ाइल',
    },
    kpis: {
      products: 'आपूर्ति उत्पाद',
      orders: 'ऑर्डर आइटम',
      totalEarnings: 'कुल पक्की कमाई',
      deliveredEarnings: 'डिलीवर हुई कमाई',
    },
    productForm: {
      heading: 'नया उत्पाद जोड़ें',
      note: 'सुपर एडमिन आपकी आपूर्ति कीमत की समीक्षा करके अंतिम बिक्री कीमत तय करते हैं।',
      category: 'श्रेणी (Category)',
      name: 'उत्पाद का नाम (जैसे: ताज़ा भैंस का दूध)',
      unitQty: 'मात्रा',
      unitType: 'इकाई',
      purchasePrice: 'आपका आपूर्ति मूल्य (₹)',
      stock: 'उपलब्ध स्टॉक',
      submit: 'मंजूरी के लिए भेजें',
    },
    stockActions: {
      stockLabel: 'वर्तमान स्टॉक',
      add5: '+5 स्टॉक',
      sub5: '-5 स्टॉक',
      markEmpty: 'स्टॉक समाप्त',
      awaitingAdmin: 'एडमिन मूल्य मंजूरी की प्रतीक्षा में',
    },
    ordersSection: {
      heading: 'आपके उत्पादों के ऑर्डर',
      empty: 'अभी तक आपके उत्पादों के लिए कोई ऑर्डर नहीं आया है।',
      earningLabel: 'आपकी कमाई',
    },
    profileSection: {
      heading: 'फ़ार्म प्रोफ़ाइल और भाषा बदलें',
      fullName: 'पूरा नाम',
      phone: 'मोबाइल नंबर',
      farmName: 'फ़ार्म / डेयरी का नाम',
      farmLocation: 'गाँव / फ़ार्म का पता',
      city: 'शहर / कस्बा',
      language: 'पसंदीदा भाषा',
      save: 'प्रोफ़ाइल सहेजें',
      savedMsg: 'फ़ार्म प्रोफ़ाइल सहेज ली गई है।',
    },
  },
};
