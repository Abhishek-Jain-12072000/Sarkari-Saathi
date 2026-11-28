import { LanguageCode } from '../types/sarkari';

export interface QuickPreset {
  id: 'farmer' | 'student' | 'health' | 'senior';
  label: string;
  hint: string;
  prompt: string;
}

export interface LocaleStrings {
  label: string;
  nativeName: string;
  heroTitle: string;
  heroSubtitle: string;
  askPlaceholder: string;
  sendLabel: string;
  uploadDocLabel: string;
  tryRationCard: string;
  tryLandRecord: string;
  listenLabel: string;
  listeningLabel: string;
  samplePrompt: string;
  samplePromptLabel: string;
  stepsTitle: [string, string, string];
  quickPresets: QuickPreset[];
}

export const LOCALES: Record<LanguageCode, LocaleStrings> = {
  en: {
    label: 'English',
    nativeName: 'English',
    heroTitle: 'Find government schemes you qualify for in minutes',
    heroSubtitle:
      'Speak in your language, tap a profile below, or upload a photo of your ration card or land record. Get clear answers, document lists, and step-by-step application help.',
    askPlaceholder:
      'Tell us about yourself (e.g., I am a farmer in Maharashtra with 1.4 hectares of land and Rs 72,000 yearly income)...',
    sendLabel: 'Find My Schemes',
    uploadDocLabel: 'Upload Photo',
    tryRationCard: 'Try Sample Ration Card',
    tryLandRecord: 'Try Sample Land Record',
    listenLabel: 'Listen in English',
    listeningLabel: 'Stop Audio',
    samplePrompt:
      'I have 1.4 hectares of rainfed land in Pune district, Maharashtra and my annual family income is Rs 72,000. My daughter is in college. Which farming, health, and scholarship schemes can I apply for?',
    samplePromptLabel: 'Farmer + Student Example',
    stepsTitle: [
      'Share details or photo',
      'See eligible schemes',
      'Prepare draft & apply',
    ],
    quickPresets: [
      {
        id: 'farmer',
        label: 'I am a Farmer',
        hint: 'Subsidy, crop insurance & KCC',
        prompt:
          'I am a small farmer in India with 1.4 hectares of land and Rs 72,000 annual income. Which farming subsidies, crop insurance, and pension schemes do I qualify for?',
      },
      {
        id: 'student',
        label: 'Student Scholarship',
        hint: 'School & college tuition aid',
        prompt:
          'My family annual income is under Rs 2,00,000 and my child is studying in college. Which central or state scholarships can we apply for?',
      },
      {
        id: 'health',
        label: 'Family Health Cover',
        hint: 'Free hospital care & maternity',
        prompt:
          'We hold a Priority Household Ration Card with annual income under Rs 1,20,000. Which free health insurance and hospital schemes cover our family?',
      },
      {
        id: 'senior',
        label: 'Senior Citizen (60+)',
        hint: 'Monthly old-age pension & health',
        prompt:
          'I am 64 years old from a low-income BPL household. Which monthly pension and senior citizen health benefits can I receive?',
      },
    ],
  },
  hi: {
    label: 'Hindi',
    nativeName: 'हिन्दी',
    heroTitle: 'जानें आप किन सरकारी योजनाओं के लिए पात्र हैं',
    heroSubtitle:
      'हिन्दी में बोलें, नीचे अपनी श्रेणी चुनें, या राशन कार्ड व जमीन के कागज की फोटो अपलोड करें। आसान भाषा में पात्रता और आवेदन के चरण पाएं।',
    askPlaceholder:
      'अपनी जानकारी लिखें या बोलें (जैसे: मेरे पास 1.4 हेक्टेयर जमीन है और सालाना आय 72,000 रुपये है)...',
    sendLabel: 'मेरी योजनाएं खोजें',
    uploadDocLabel: 'फोटो अपलोड करें',
    tryRationCard: 'सैंपल राशन कार्ड',
    tryLandRecord: 'सैंपल जमीन रिकॉर्ड',
    listenLabel: 'हिन्दी में सुनें',
    listeningLabel: 'ऑडियो रोकें',
    samplePrompt:
      'मेरे पास महाराष्ट्र के पुणे जिले में 1.4 हेक्टेयर खेती की जमीन है और परिवार की सालाना आय 72,000 रुपये है। मेरी बेटी कॉलेज में पढ़ती है। मुझे किन सरकारी योजनाओं का लाभ मिल सकता है?',
    samplePromptLabel: 'किसान + छात्र उदाहरण',
    stepsTitle: [
      'जानकारी बोलें या फोटो दें',
      'पात्र योजनाएं देखें',
      'ड्राफ्ट तैयार करें और आवेदन करें',
    ],
    quickPresets: [
      {
        id: 'farmer',
        label: 'मैं किसान हूँ',
        hint: 'किसान सम्मान, फसल बीमा, KCC',
        prompt:
          'मैं एक छोटा किसान हूँ, मेरे पास 1.4 हेक्टेयर जमीन है और सालाना आय 72,000 रुपये है। मुझे किन कृषि और पेंशन योजनाओं का लाभ मिल सकता है?',
      },
      {
        id: 'student',
        label: 'छात्रवृत्ति (पढ़ाई)',
        hint: 'स्कूल और कॉलेज फीस सहायता',
        prompt:
          'मेरे परिवार की सालाना आय 2 लाख रुपये से कम है और मेरी बेटी कॉलेज में पढ़ती है। उसे कौन सी सरकारी छात्रवृत्ति मिल सकती है?',
      },
      {
        id: 'health',
        label: 'परिवार स्वास्थ्य बीमा',
        hint: 'मुफ्त अस्पताल इलाज व मातृत्व सहायता',
        prompt:
          'हमारे पास राशन कार्ड है और सालाना आय 1.2 लाख रुपये से कम है। हमारे परिवार को कौन सी मुफ्त स्वास्थ्य बीमा योजना मिल सकती है?',
      },
      {
        id: 'senior',
        label: 'वरिष्ठ नागरिक (60+)',
        hint: 'मासिक वृद्धावस्था पेंशन',
        prompt:
          'मेरी उम्र 64 वर्ष है और मैं कम आय वाले परिवार से हूँ। मुझे कौन सी सरकारी मासिक पेंशन और स्वास्थ्य सुविधा मिल सकती है?',
      },
    ],
  },
  ta: {
    label: 'Tamil',
    nativeName: 'தமிழ்',
    heroTitle: 'உங்களுக்கு தகுதியான அரசு திட்டங்களை எளிதாக அறிந்து கொள்ளுங்கள்',
    heroSubtitle:
      'தமிழில் பேசுங்கள், கீழே உள்ள பிரிவைத் தேர்ந்தெடுங்கள் அல்லது ரேஷன் கார்டு / நில ஆவணப் புகைப்படத்தைப் பதிவேற்றுங்கள்.',
    askPlaceholder:
      'உங்கள் விவரங்களைக் கூறவும் (எ.கா. 1.4 ஹெக்டேர் நிலம், ஆண்டு வருமானம் ரூ.72,000)...',
    sendLabel: 'திட்டங்களைக் காண்க',
    uploadDocLabel: 'புகைப்படம் பதிவேற்று',
    tryRationCard: 'மாதிரி ரேஷன் கார்டு',
    tryLandRecord: 'மாதிரி நில ஆவணம்',
    listenLabel: 'தமிழில் கேளுங்கள்',
    listeningLabel: 'ஒலியை நிறுத்து',
    samplePrompt:
      'என்னிடம் 1.4 ஹெக்டேர் விவசாய நிலம் உள்ளது, குடும்ப ஆண்டு வருமானம் ரூ.72,000. என் மகள் கல்லூரியில் படிக்கிறார். நான் எந்த விவசாயம், மருத்துவம் மற்றும் கல்வித் திட்டங்களுக்கு விண்ணப்பிக்கலாம்?',
    samplePromptLabel: 'விவசாயி + மாணவர் உதாரணம்',
    stepsTitle: [
      'விவரம் அல்லது புகைப்படம்',
      'தகுதியான திட்டங்கள்',
      'விண்ணப்ப நகல் & வழிமுறை',
    ],
    quickPresets: [
      {
        id: 'farmer',
        label: 'நான் விவசாயி',
        hint: 'உதவித்தொகை & பயிர் காப்பீடு',
        prompt:
          'என்னிடம் 1.4 ஹெக்டேர் விவசாய நிலம் உள்ளது, ஆண்டு வருமானம் ரூ.72,000. எனக்கு எந்த விவசாய உதவித்தொகை மற்றும் பயிர் காப்பீட்டுத் திட்டங்கள் கிடைக்கும்?',
      },
      {
        id: 'student',
        label: 'மாணவர் உதவித்தொகை',
        hint: 'பள்ளி & கல்லூரி கல்வி உதவி',
        prompt:
          'எங்கள் குடும்ப ஆண்டு வருமானம் ரூ.2 லட்சத்திற்குள் உள்ளது, என் மகள் கல்லூரியில் படிக்கிறார். எந்த கல்வி உதவித்தொகைக்கு விண்ணப்பிக்கலாம்?',
      },
      {
        id: 'health',
        label: 'குடும்ப மருத்துவக் காப்பீடு',
        hint: 'இலவச மருத்துவ சிகிச்சை',
        prompt:
          'எங்களிடம் முன்னுரிமை ரேஷன் கார்டு உள்ளது. எங்கள் குடும்பத்திற்கு எந்த இலவச மருத்துவக் காப்பீட்டுத் திட்டம் கிடைக்கும்?',
      },
      {
        id: 'senior',
        label: 'மூத்த குடிமகன் (60+)',
        hint: 'மாதாந்திர ஓய்வூதியம்',
        prompt:
          'எனக்கு 64 வயது ஆகிறது, குறைந்த வருமானம் கொண்ட குடும்பம். எனக்கு எந்த முதியோர் ஓய்வூதியம் மற்றும் மருத்துவ உதவி கிடைக்கும்?',
      },
    ],
  },
  mr: {
    label: 'Marathi',
    nativeName: 'मराठी',
    heroTitle: 'तुम्ही कोणत्या सरकारी योजनांसाठी पात्र आहात ते सहज जाणून घ्या',
    heroSubtitle:
      'मराठीत बोला, खालील पर्याय निवडा किंवा रेशन कार्ड व ७/१२ उताऱ्याचा फोटो अपलोड करा. सोप्या भाषेत माहिती व अर्जाची पायरी पहा.',
    askPlaceholder:
      'तुमची माहिती लिहा किंवा बोला (उदा. १.४ हेक्टर शेती, वार्षिक उत्पन्न ७२,००० रुपये)...',
    sendLabel: 'माझ्या योजना शोधा',
    uploadDocLabel: 'फोटो अपलोड करा',
    tryRationCard: 'नमुना रेशन कार्ड',
    tryLandRecord: 'नमुना ७/१२ उतारा',
    listenLabel: 'मराठीत ऐका',
    listeningLabel: 'ऑडिओ थांबवा',
    samplePrompt:
      'माझ्याकडे पुणे जिल्ह्यात १.४ हेक्टर कोरडवाहू शेती आहे आणि कुटुंबाचे वार्षिक उत्पन्न ७२,००० रुपये आहे. माझी मुलगी कॉलेजमध्ये शिकते. मला कोणकोणत्या सरकारी योजनांचा लाभ मिळू शकतो?',
    samplePromptLabel: 'शेतकरी + विद्यार्थी उदाहरण',
    stepsTitle: [
      'माहिती बोला किंवा फोटो द्या',
      'पात्र योजना पहा',
      'मसुदा तयार करून अर्ज करा',
    ],
    quickPresets: [
      {
        id: 'farmer',
        label: 'मी शेतकरी आहे',
        hint: 'शेतकरी सन्मान, पीक विमा, KCC',
        prompt:
          'माझ्याकडे महाराष्ट्रात १.४ हेक्टर शेती आहे आणि वार्षिक उत्पन्न ७२,००० रुपये आहे. मला कोणत्या शेतकरी व पीक विमा योजनांचा लाभ मिळेल?',
      },
      {
        id: 'student',
        label: 'विद्यार्थी शिष्यवृत्ती',
        hint: 'शाळा व कॉलेज फी मदत',
        prompt:
          'माझ्या कुटुंबाचे वार्षिक उत्पन्न २ लाखांपेक्षा कमी आहे आणि माझी मुलगी कॉलेजमध्ये शिकते. कोणती शिष्यवृत्ती मिळू शकते?',
      },
      {
        id: 'health',
        label: 'कुटुंब आरोग्य विमा',
        hint: 'मोफत रुग्णालय उपचार',
        prompt:
          'आमच्याकडे रेशन कार्ड आहे आणि वार्षिक उत्पन्न १.२ लाखांपेक्षा कमी आहे. आम्हाला कोणती मोफत आरोग्य विमा योजना लागू होते?',
      },
      {
        id: 'senior',
        label: 'ज्येष्ठ नागरिक (६०+)',
        hint: 'मासिक वृद्धापकाळ पेन्शन',
        prompt:
          'माझे वय ६४ वर्षे आहे आणि आमचे उत्पन्न कमी आहे. मला कोणती सरकारी पेन्शन व आरोग्य सुविधा मिळू शकते?',
      },
    ],
  },
};
