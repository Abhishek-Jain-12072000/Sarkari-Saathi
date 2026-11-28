import { EvaluatedSchemeMatch, LanguageCode } from '../types/sarkari';

export type NeedCategory = 'farming' | 'education' | 'health' | 'pension' | 'general';

export interface CitizenProfileDraft {
  need?: NeedCategory;
  state?: string;
  incomeLabel?: string;
  annualIncomeInr?: number;
  extraDetail?: string; // land size for farming, education level for student, age for senior
  rawNotes: string[];
}

export interface IntakeQuestion {
  field: 'need' | 'state' | 'income' | 'extra';
  questionText: string;
  options: Array<{ label: string; value: string }>;
  skipLabel: string;
}

const INDIAN_STATES: Array<{ canonical: string; patterns: RegExp }> = [
  { canonical: 'Maharashtra', patterns: /maharashtra|pune|mumbai|nagpur|nashik|महाराष्ट्र|पुणे|मुंबई/i },
  { canonical: 'Uttar Pradesh', patterns: /uttar\s*pradesh|\bup\b|lucknow|varanasi|kanpur|उत्तर\s*प्रदेश|लखनऊ/i },
  { canonical: 'Tamil Nadu', patterns: /tamil\s*nadu|chennai|madurai|coimbatore|தமிழ்நாடு|சென்னை/i },
  { canonical: 'Karnataka', patterns: /karnataka|bengaluru|bangalore|mysuru|कर्नाटक/i },
  { canonical: 'Bihar', patterns: /bihar|patna|बिहार|पटना/i },
  { canonical: 'Gujarat', patterns: /gujarat|ahmedabad|surat|गुजरात/i },
  { canonical: 'Rajasthan', patterns: /rajasthan|jaipur|राजस्थान/i },
  { canonical: 'Madhya Pradesh', patterns: /madhya\s*pradesh|\bmp\b|bhopal|indore|मध्य\s*प्रदेश/i },
  { canonical: 'West Bengal', patterns: /west\s*bengal|kolkata|पश्चिम\s*बंगाल/i },
  { canonical: 'Kerala', patterns: /kerala|kochi|thiruvananthapuram|केरल/i },
  { canonical: 'Andhra Pradesh', patterns: /andhra\s*pradesh|visakhapatnam|vijayawada|आंध्र\s*प्रदेश/i },
  { canonical: 'Telangana', patterns: /telangana|hyderabad|तेलंगाना/i },
  { canonical: 'Punjab', patterns: /punjab|amritsar|ludhiana|पंजाब/i },
  { canonical: 'Haryana', patterns: /haryana|gurugram|faridabad|हरियाणा/i },
  { canonical: 'Delhi', patterns: /\bdelhi\b|new\s*delhi|दिल्ली/i },
  { canonical: 'Odisha', patterns: /odisha|orissa|bhubaneswar|ओडिशा/i },
  { canonical: 'Assam', patterns: /assam|guwahati|असम/i },
  { canonical: 'Jharkhand', patterns: /jharkhand|ranchi|झारखंड/i },
  { canonical: 'Chhattisgarh', patterns: /chhattisgarh|raipur|छत्तीसगढ़/i },
  { canonical: 'Other Indian State', patterns: /other\s*state|all\s*india|india|अन्य\s*राज्य|भारत|மற்ற\s*மாநிலம்/i },
];

export function extractDetailsFromText(
  text: string,
  prev: CitizenProfileDraft
): CitizenProfileDraft {
  const next: CitizenProfileDraft = {
    ...prev,
    rawNotes: [...prev.rawNotes, text.trim()].filter(Boolean),
  };

  // Detect need / category
  if (
    /farm|kisan|crop|agri|land|kcc|किसान|खेती|कृषि|जमीन|शेतकरी|शेती|पीक|விவசாய|நிலம்|பயிர்/i.test(
      text
    )
  ) {
    next.need = 'farming';
  } else if (
    /student|scholar|college|school|tuition|study|degree|छात्र|पढ़ाई|कॉलेज|स्कूल|विद्यार्थी|शिष्यवृत्ती|शाळा|மாணவர்|கல்லூரி|உதவித்தொகை/i.test(
      text
    )
  ) {
    next.need = 'education';
  } else if (
    /health|hospital|medical|ayushman|maternity|pregnant|insurance|doctor|स्वास्थ्य|अस्पताल|इलाज|आरोग्य|रुग्णालय|மருத்துவ|காப்பீடு/i.test(
      text
    )
  ) {
    next.need = 'health';
  } else if (
    /pension|senior|old\s*age|elder|widow|retired|60\+|पेंशन|वरिष्ठ|वृद्धा|पेन्शन|ज्येष्ठ|ஓய்வூதியம்|மூத்த|முதியோர்/i.test(
      text
    )
  ) {
    next.need = 'pension';
  } else if (!next.need && /all\s*scheme|welfare|ration|subsidy|योजना|திட்டம்/i.test(text)) {
    next.need = 'general';
  }

  // Detect state
  for (const st of INDIAN_STATES) {
    if (st.patterns.test(text)) {
      next.state = st.canonical;
      break;
    }
  }

  // Detect income
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(lakh|lac|लाख|லட்சம்)/i);
  const rsMatch = text.match(/(?:rs\.?|inr|₹|income|आय|उत्पन्न|வருமானம்)\s*[:\-]?\s*(\d[\d,]{3,7})/i);
  const plainAmountMatch = text.match(/\b(\d{2},\d{3}|\d{1},\d{2},\d{3}|\d{5,6})\b/);

  if (/under\s*1\s*lakh|below\s*1\s*lakh|bpl|antyodaya|1\s*लाख\s*से\s*कम|१\s*लाखापेक्षा\s*कमी|1\s*லட்சத்திற்குள்/i.test(text)) {
    next.annualIncomeInr = 80000;
    next.incomeLabel = 'Under ₹1,00,000 / year';
  } else if (/1\s*[-–to]+\s*2\.?5\s*lakh|under\s*2\.?5\s*lakh|under\s*2\s*lakh|2\s*लाख|२\s*लाख|2\s*லட்சம்/i.test(text)) {
    next.annualIncomeInr = 180000;
    next.incomeLabel = '₹1,00,000 – ₹2,50,000 / year';
  } else if (/2\.?5\s*[-–to]+\s*5\s*lakh|under\s*5\s*lakh|5\s*लाख|५\s*लाख|5\s*லட்சம்/i.test(text)) {
    next.annualIncomeInr = 350000;
    next.incomeLabel = '₹2,50,000 – ₹5,00,000 / year';
  } else if (/above\s*5\s*lakh|more\s*than\s*5\s*lakh|5\s*लाख\s*से\s*अधिक|५\s*लाखांपेक्षा\s*जास्त/i.test(text)) {
    next.annualIncomeInr = 600000;
    next.incomeLabel = 'Above ₹5,00,000 / year';
  } else if (lakhMatch) {
    const val = Math.round(parseFloat(lakhMatch[1]) * 100000);
    if (val > 0) {
      next.annualIncomeInr = val;
      next.incomeLabel = `₹${val.toLocaleString('en-IN')} / year`;
    }
  } else if (rsMatch) {
    const val = parseInt(rsMatch[1].replace(/,/g, ''), 10);
    if (val >= 5000 && val <= 50000000) {
      next.annualIncomeInr = val;
      next.incomeLabel = `₹${val.toLocaleString('en-IN')} / year`;
    }
  } else if (plainAmountMatch) {
    const val = parseInt(plainAmountMatch[1].replace(/,/g, ''), 10);
    if (val >= 10000 && val <= 5000000) {
      next.annualIncomeInr = val;
      next.incomeLabel = `₹${val.toLocaleString('en-IN')} / year`;
    }
  }

  // Detect extra detail based on need
  if (
    /hectare|acre|bigha|landless|tenant|small\s*farmer|marginal|हेक्टेयर|एकड़|हेक्टर|एकर|भूमिहीन|ஹெக்டேர்|ஏக்கர்/i.test(
      text
    )
  ) {
    next.extraDetail = text.trim().slice(0, 80);
  } else if (
    /college|school|10th|12th|graduat|post.?grad|diploma|engineering|medical|कॉलेज|स्कूल|शाळा|महाविद्यालय|கல்லூரி|பள்ளி/i.test(
      text
    )
  ) {
    next.extraDetail = text.trim().slice(0, 80);
  } else if (/\b([6-9]\d)\s*(?:years?|yrs?|age|वर्ष|साल|वय|வயது)|\b60\+|senior\s*citizen|widow/i.test(text)) {
    next.extraDetail = text.trim().slice(0, 80);
  } else if (/priority\s*household|ration\s*card|bpl|yellow\s*card|orange\s*card|राशन|रेशन|ரேஷன்/i.test(text)) {
    next.extraDetail = text.trim().slice(0, 80);
  }

  return next;
}

export function getNextMissingQuestion(
  profile: CitizenProfileDraft,
  language: LanguageCode
): IntakeQuestion | null {
  const skipLabels: Record<LanguageCode, string> = {
    en: 'Skip & Check Schemes Now',
    hi: 'छोड़ें और अभी योजनाएं खोजें',
    ta: 'தவிர்த்து இப்போதே தேடு',
    mr: 'वगळा आणि आता योजना शोधा',
  };

  if (!profile.need) {
    const q: Record<LanguageCode, IntakeQuestion> = {
      en: {
        field: 'need',
        questionText: 'Which type of government scheme are you looking for today?',
        options: [
          { label: 'Farming & Crop Aid', value: 'I am a farmer looking for farming subsidies and crop insurance.' },
          { label: 'Student Scholarship', value: 'I am looking for a student scholarship.' },
          { label: 'Family Health Cover', value: 'I am looking for free family health insurance and hospital cover.' },
          { label: 'Senior / Pension', value: 'I am looking for old-age or monthly pension schemes.' },
        ],
        skipLabel: skipLabels.en,
      },
      hi: {
        field: 'need',
        questionText: 'आप आज किस प्रकार की सरकारी योजना खोज रहे हैं?',
        options: [
          { label: 'किसान व कृषि सहायता', value: 'मैं किसान हूँ और कृषि व फसल बीमा योजना चाहता हूँ।' },
          { label: 'छात्रवृत्ति (पढ़ाई)', value: 'मुझे छात्रवृत्ति योजना की जानकारी चाहिए।' },
          { label: 'परिवार स्वास्थ्य बीमा', value: 'मुझे मुफ्त परिवार स्वास्थ्य बीमा योजना चाहिए।' },
          { label: 'वरिष्ठ नागरिक / पेंशन', value: 'मुझे वृद्धावस्था या मासिक पेंशन योजना चाहिए।' },
        ],
        skipLabel: skipLabels.hi,
      },
      ta: {
        field: 'need',
        questionText: 'இன்று எந்த வகை அரசு திட்டத்தைத் தேடுகிறீர்கள்?',
        options: [
          { label: 'விவசாயம் & பயிர் காப்பீடு', value: 'நான் விவசாயி, விவசாய உதவித்தொகை தேடுகிறேன்.' },
          { label: 'மாணவர் உதவித்தொகை', value: 'மாணவர் கல்வி உதவித்தொகை தேடுகிறேன்.' },
          { label: 'குடும்ப மருத்துவக் காப்பீடு', value: 'இலவச குடும்ப மருத்துவக் காப்பீடு தேடுகிறேன்.' },
          { label: 'மூத்த குடிமகன் / ஓய்வூதியம்', value: 'முதியோர் ஓய்வூதியத் திட்டம் தேடுகிறேன்.' },
        ],
        skipLabel: skipLabels.ta,
      },
      mr: {
        field: 'need',
        questionText: 'आज तुम्ही कोणत्या प्रकारची सरकारी योजना शोधत आहात?',
        options: [
          { label: 'शेतकरी व पीक मदत', value: 'मी शेतकरी आहे, मला शेती व पीक विमा योजना हवी आहे.' },
          { label: 'विद्यार्थी शिष्यवृत्ती', value: 'मला विद्यार्थी शिष्यवृत्ती योजना हवी आहे.' },
          { label: 'कुटुंब आरोग्य विमा', value: 'मला मोफत कुटुंब आरोग्य विमा योजना हवी आहे.' },
          { label: 'ज्येष्ठ नागरिक / पेन्शन', value: 'मला वृद्धापकाळ पेन्शन योजना हवी आहे.' },
        ],
        skipLabel: skipLabels.mr,
      },
    };
    return q[language];
  }

  if (!profile.state) {
    const q: Record<LanguageCode, IntakeQuestion> = {
      en: {
        field: 'state',
        questionText: 'Great! Which Indian state do you live in? (This helps me include both Central and State schemes.)',
        options: [
          { label: 'Maharashtra', value: 'I live in Maharashtra' },
          { label: 'Uttar Pradesh', value: 'I live in Uttar Pradesh' },
          { label: 'Tamil Nadu', value: 'I live in Tamil Nadu' },
          { label: 'Karnataka', value: 'I live in Karnataka' },
          { label: 'Bihar', value: 'I live in Bihar' },
          { label: 'Other State (All India)', value: 'Other state in India' },
        ],
        skipLabel: skipLabels.en,
      },
      hi: {
        field: 'state',
        questionText: 'अच्छा! आप भारत के किस राज्य में रहते हैं? (इससे केंद्र और राज्य दोनों की योजनाएं मिलेंगी।)',
        options: [
          { label: 'महाराष्ट्र', value: 'मैं महाराष्ट्र में रहता हूँ' },
          { label: 'उत्तर प्रदेश', value: 'मैं उत्तर प्रदेश में रहता हूँ' },
          { label: 'बिहार', value: 'मैं बिहार में रहता हूँ' },
          { label: 'मध्य प्रदेश', value: 'मैं मध्य प्रदेश में रहता हूँ' },
          { label: 'राजस्थान', value: 'मैं राजस्थान में रहता हूँ' },
          { label: 'अन्य राज्य', value: 'अन्य राज्य भारत' },
        ],
        skipLabel: skipLabels.hi,
      },
      ta: {
        field: 'state',
        questionText: 'நல்லது! நீங்கள் எந்த மாநிலத்தில் வசிக்கிறீர்கள்?',
        options: [
          { label: 'தமிழ்நாடு', value: 'நான் தமிழ்நாட்டில் வசிக்கிறேன்' },
          { label: 'கர்நாடகா', value: 'Karnataka' },
          { label: 'கேரளா', value: 'Kerala' },
          { label: 'மகாராஷ்டிரா', value: 'Maharashtra' },
          { label: 'மற்ற மாநிலம்', value: 'Other state in India' },
        ],
        skipLabel: skipLabels.ta,
      },
      mr: {
        field: 'state',
        questionText: 'छान! तुम्ही भारतातील कोणत्या राज्यात राहता? (केंद्र व राज्य योजना दोन्ही तपासण्यासाठी)',
        options: [
          { label: 'महाराष्ट्र', value: 'मी महाराष्ट्रात राहतो' },
          { label: 'कर्नाटक', value: 'Karnataka' },
          { label: 'गुजरात', value: 'Gujarat' },
          { label: 'मध्य प्रदेश', value: 'Madhya Pradesh' },
          { label: 'इतर राज्य', value: 'Other state in India' },
        ],
        skipLabel: skipLabels.mr,
      },
    };
    return q[language];
  }

  if (!profile.annualIncomeInr) {
    const q: Record<LanguageCode, IntakeQuestion> = {
      en: {
        field: 'income',
        questionText: `Got it (${profile.state}). Roughly what is your yearly family income?`,
        options: [
          { label: 'Under ₹1 Lakh', value: 'My annual family income is under 1 lakh' },
          { label: '₹1 – ₹2.5 Lakh', value: 'My annual family income is 1 to 2.5 lakh' },
          { label: '₹2.5 – ₹5 Lakh', value: 'My annual family income is 2.5 to 5 lakh' },
          { label: 'Above ₹5 Lakh', value: 'My annual family income is above 5 lakh' },
        ],
        skipLabel: skipLabels.en,
      },
      hi: {
        field: 'income',
        questionText: `समझ गया (${profile.state})। आपके परिवार की सालाना आय लगभग कितनी है?`,
        options: [
          { label: '₹1 लाख से कम', value: 'मेरी सालाना आय 1 लाख से कम है' },
          { label: '₹1 – ₹2.5 लाख', value: 'मेरी सालाना आय 2 लाख रुपये है' },
          { label: '₹2.5 – ₹5 लाख', value: 'मेरी सालाना आय 3.5 लाख रुपये है' },
          { label: '₹5 लाख से अधिक', value: 'मेरी सालाना आय 5 लाख से अधिक है' },
        ],
        skipLabel: skipLabels.hi,
      },
      ta: {
        field: 'income',
        questionText: `புரிந்தது (${profile.state}). உங்கள் குடும்ப ஆண்டு வருமானம் எவ்வளவு?`,
        options: [
          { label: 'ரூ.1 லட்சத்திற்குள்', value: 'annual family income is under 1 lakh' },
          { label: 'ரூ.1 – ரூ.2.5 லட்சம்', value: 'annual family income is 1 to 2.5 lakh' },
          { label: 'ரூ.2.5 – ரூ.5 லட்சம்', value: 'annual family income is 2.5 to 5 lakh' },
          { label: 'ரூ.5 லட்சத்திற்கு மேல்', value: 'annual family income is above 5 lakh' },
        ],
        skipLabel: skipLabels.ta,
      },
      mr: {
        field: 'income',
        questionText: `समजले (${profile.state}). तुमच्या कुटुंबाचे वार्षिक उत्पन्न अंदाजे किती आहे?`,
        options: [
          { label: '₹१ लाखापेक्षा कमी', value: 'माझे वार्षिक उत्पन्न १ लाखापेक्षा कमी आहे' },
          { label: '₹१ – ₹२.५ लाख', value: 'माझे वार्षिक उत्पन्न २ लाख रुपये आहे' },
          { label: '₹२.५ – ₹५ लाख', value: 'माझे वार्षिक उत्पन्न ३.५ लाख रुपये आहे' },
          { label: '₹५ लाखांपेक्षा जास्त', value: 'माझे वार्षिक उत्पन्न ५ लाखांपेक्षा जास्त आहे' },
        ],
        skipLabel: skipLabels.mr,
      },
    };
    return q[language];
  }

  if (!profile.extraDetail && profile.need === 'farming') {
    const q: Record<LanguageCode, IntakeQuestion> = {
      en: {
        field: 'extra',
        questionText: 'One last detail: how much agricultural land do you cultivate?',
        options: [
          { label: 'Under 2 Hectares (Small Farmer)', value: 'I have 1.4 hectares of small farming land' },
          { label: '2 – 5 Hectares', value: 'I have 3 hectares of agricultural land' },
          { label: 'Tenant / Landless Farmer', value: 'I am a tenant landless farmer' },
        ],
        skipLabel: skipLabels.en,
      },
      hi: {
        field: 'extra',
        questionText: 'एक आखिरी सवाल: आपके पास कितनी खेती की जमीन है?',
        options: [
          { label: '2 हेक्टेयर से कम (छोटे किसान)', value: 'मेरे पास 1.4 हेक्टेयर खेती की जमीन है' },
          { label: '2 – 5 हेक्टेयर', value: 'मेरे पास 3 हेक्टेयर खेती की जमीन है' },
          { label: 'बटाईदार / भूमिहीन किसान', value: 'मैं भूमिहीन किसान हूँ' },
        ],
        skipLabel: skipLabels.hi,
      },
      ta: {
        field: 'extra',
        questionText: 'கடைசி கேள்வி: உங்களிடம் எவ்வளவு விவசாய நிலம் உள்ளது?',
        options: [
          { label: '2 ஹெக்டேருக்கும் குறைவு', value: 'I have 1.4 hectares of small farming land' },
          { label: '2 – 5 ஹெக்டேர்', value: 'I have 3 hectares of agricultural land' },
          { label: 'நிலமற்ற விவசாயி', value: 'I am a tenant landless farmer' },
        ],
        skipLabel: skipLabels.ta,
      },
      mr: {
        field: 'extra',
        questionText: 'शेवटचा प्रश्न: तुमच्याकडे किती शेतीची जमीन आहे?',
        options: [
          { label: '२ हेक्टरपेक्षा कमी (अल्पभूधारक)', value: 'माझ्याकडे १.४ हेक्टर शेती आहे' },
          { label: '२ – ५ हेक्टर', value: 'माझ्याकडे ३ हेक्टर शेती आहे' },
          { label: 'भूमिहीन / भाडेपट्टी शेतकरी', value: 'मी भूमिहीन शेतकरी आहे' },
        ],
        skipLabel: skipLabels.mr,
      },
    };
    return q[language];
  }

  if (!profile.extraDetail && profile.need === 'education') {
    const q: Record<LanguageCode, IntakeQuestion> = {
      en: {
        field: 'extra',
        questionText: 'One last detail: which class or course is the student studying in?',
        options: [
          { label: 'School (Class 9–12)', value: 'Studying in school class 10th to 12th' },
          { label: 'College / Graduation', value: 'Studying in college graduation degree' },
          { label: 'Engineering / Medical / Diploma', value: 'Studying in engineering or diploma college' },
        ],
        skipLabel: skipLabels.en,
      },
      hi: {
        field: 'extra',
        questionText: 'एक आखिरी सवाल: छात्र किस कक्षा या कोर्स में पढ़ रहा है?',
        options: [
          { label: 'स्कूल (कक्षा 9–12)', value: 'स्कूल कक्षा 10 से 12 में पढ़ाई' },
          { label: 'कॉलेज / स्नातक', value: 'कॉलेज स्नातक डिग्री में पढ़ाई' },
          { label: 'इंजीनियरिंग / डिप्लोमा', value: 'इंजीनियरिंग या डिप्लोमा कॉलेज में पढ़ाई' },
        ],
        skipLabel: skipLabels.hi,
      },
      ta: {
        field: 'extra',
        questionText: 'கடைசி கேள்வி: மாணவர் எந்த வகுப்பு அல்லது படிப்பில் படிக்கிறார்?',
        options: [
          { label: 'பள்ளி (9–12 வகுப்பு)', value: 'Studying in school class 10th to 12th' },
          { label: 'கல்லூரி / பட்டப்படிப்பு', value: 'Studying in college graduation degree' },
          { label: 'பொறியியல் / டிப்ளமோ', value: 'Studying in engineering or diploma college' },
        ],
        skipLabel: skipLabels.ta,
      },
      mr: {
        field: 'extra',
        questionText: 'शेवटचा प्रश्न: विद्यार्थी कोणत्या वर्गात किंवा अभ्यासक्रमात शिकत आहे?',
        options: [
          { label: 'शाळा (इयत्ता ९वी–१२वी)', value: 'शाळा इयत्ता १०वी ते १२वी मध्ये शिक्षण' },
          { label: 'कॉलेज / पदवी', value: 'कॉलेज पदवी अभ्यासक्रमात शिक्षण' },
          { label: 'अभियांत्रिकी / डिप्लोमा', value: 'अभियांत्रिकी किंवा डिप्लोमा कॉलेजमध्ये शिक्षण' },
        ],
        skipLabel: skipLabels.mr,
      },
    };
    return q[language];
  }

  return null;
}

export function buildProfileSearchPrompt(profile: CitizenProfileDraft): string {
  const parts: string[] = [];
  if (profile.need && profile.need !== 'general') {
    parts.push(`Category focus: ${profile.need}.`);
  }
  if (profile.state) {
    parts.push(`State: ${profile.state}.`);
  }
  if (profile.annualIncomeInr) {
    parts.push(`Annual family income: Rs ${profile.annualIncomeInr.toLocaleString('en-IN')}.`);
  }
  if (profile.extraDetail) {
    parts.push(`Additional profile detail: ${profile.extraDetail}.`);
  }
  if (profile.rawNotes.length > 0) {
    parts.push(`Citizen notes: ${profile.rawNotes.slice(-4).join(' | ')}`);
  }
  parts.push(
    'Please check all eligible Central and State Indian government schemes for this citizen, explain benefits and required documents simply, and prepare a pre-filled draft for the top scheme.'
  );
  return parts.join(' ');
}

export function matchSchemeSelectionIntent(
  text: string,
  matches: EvaluatedSchemeMatch[]
): EvaluatedSchemeMatch | null {
  if (matches.length === 0) return null;
  const lower = text.trim().toLowerCase();

  // Direct numeric / ordinal selection ("1", "first", "option 1", "पहली", "दूसरी", etc.)
  if (/^(?:select\s+|draft\s+|choose\s+|option\s+|scheme\s+|number\s+)?(1|one|first|1st)\b|पहल[ाी]|प्रथम|முதல்/i.test(lower)) {
    return matches[0] ?? null;
  }
  if (/^(?:select\s+|draft\s+|choose\s+|option\s+|scheme\s+|number\s+)?(2|two|second|2nd)\b|दूसर[ाी]|दुसर[ाी]|இரண்டா/i.test(lower)) {
    return matches[1] ?? null;
  }
  if (/^(?:select\s+|draft\s+|choose\s+|option\s+|scheme\s+|number\s+)?(3|three|third|3rd)\b|तीसर[ाी]|तिसर[ाी]|மூன்றா/i.test(lower)) {
    return matches[2] ?? null;
  }

  // Name match if user says "select PM-KISAN" or "draft Ayushman Bharat"
  const looksLikeSelect =
    /select|draft|apply|choose|pick|finali[sz]e|confirm|want|chahiye|करा|चुनें|தேர்ந்தெடு/i.test(lower) ||
    lower.length <= 40;
  if (!looksLikeSelect) return null;

  for (const m of matches) {
    const mName = m.schemeName.toLowerCase();
    if (lower.includes(mName) || lower.includes(m.schemeId.toLowerCase())) {
      return m;
    }
    const keywords = mName
      .split(/[\s\-–(),]+/)
      .filter((w) => w.length >= 5 && !['scheme', 'yojana', 'pradhan', 'mantri', 'national', 'india', 'cover'].includes(w));
    if (keywords.some((kw) => lower.includes(kw))) {
      return m;
    }
  }
  return null;
}
