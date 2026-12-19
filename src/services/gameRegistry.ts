import type { GameDefinition, GameId, LocaleCode, Pillar } from '../types/cognitive';

export const PILLAR_ORDER: Pillar[] = [
  'memory',
  'attention',
  'speed',
  'flexibility',
  'spatial',
];

export const PILLAR_COLORS: Record<
  Pillar,
  { hex: string; bg: string; text: string; border: string; badge: string }
> = {
  memory: {
    hex: '#0D9488',
    bg: 'bg-teal-50',
    text: 'text-teal-800',
    border: 'border-teal-200',
    badge: 'bg-teal-100 text-teal-800',
  },
  attention: {
    hex: '#4F46E5',
    bg: 'bg-indigo-50',
    text: 'text-indigo-800',
    border: 'border-indigo-200',
    badge: 'bg-indigo-100 text-indigo-800',
  },
  speed: {
    hex: '#0284C7',
    bg: 'bg-sky-50',
    text: 'text-sky-800',
    border: 'border-sky-200',
    badge: 'bg-sky-100 text-sky-800',
  },
  flexibility: {
    hex: '#D97706',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-800',
  },
  spatial: {
    hex: '#7C3AED',
    bg: 'bg-violet-50',
    text: 'text-violet-800',
    border: 'border-violet-200',
    badge: 'bg-violet-100 text-violet-800',
  },
};

export const GAMES: GameDefinition[] = [
  {
    id: 'sequence-grid',
    pillar: 'memory',
    name: 'Sequence Grid',
    shortDesc: 'Watch tiles illuminate in sequence and reproduce the exact pattern.',
    targetSkill: 'Visuospatial Working Memory Span',
    estimatedSeconds: 75,
    rules: [
      'Watch the highlighted tile sequence carefully until the prompt switches to Your Turn.',
      'Tap or navigate tiles in the exact order shown.',
      'Grid dimensions (3x3 up to 5x5) and sequence length scale with your adaptive level.',
    ],
    controls: {
      keyboard: 'Arrow keys to move focus, Enter or Space to select tile, Escape to pause.',
      touch: 'Tap each tile directly in sequence.',
    },
    science: {
      mechanism:
        'Modeled after the Corsi Block-Tapping Task, activating right-hemisphere parietal and dorsolateral prefrontal working-memory circuits.',
      realWorldBenefit:
        'Supports retaining multi-step directions, spatial layouts, and sequential procedures without losing your place.',
      measuredMetrics: 'Sequence accuracy, span capacity, and inter-tap recall latency (ms).',
    },
  },
  {
    id: 'n-back',
    pillar: 'memory',
    name: 'N-Back Match',
    shortDesc: 'Identify when the current shape-color stimulus matches N steps earlier.',
    targetSkill: 'Working Memory Updating',
    estimatedSeconds: 85,
    rules: [
      'Observe the continuous stream of paired shapes and colors.',
      'Press MATCH when the current item equals the item shown N steps ago (1-Back at early levels, up to 3-Back at high levels).',
      'Press NO MATCH (or wait cleanly) when it differs—accuracy and speed both count.',
    ],
    controls: {
      keyboard: 'Space or 1 for Match, 2 or Right Arrow for No Match, Escape to pause.',
      touch: 'Tap the Match or No Match action buttons.',
    },
    science: {
      mechanism:
        'Continuous working-memory updating requires actively maintaining, shifting, and replacing short-term buffers under time pressure.',
      realWorldBenefit:
        'Strengthens comprehension during complex conversations, reading dense material, and tracking moving variables.',
      measuredMetrics: 'Hit rate, false-alarm control, and match-decision reaction time (ms).',
    },
  },
  {
    id: 'stroop',
    pillar: 'attention',
    name: 'Stroop Color Challenge',
    shortDesc: 'Select the ink color of the displayed word while ignoring the written text.',
    targetSkill: 'Interference Control & Selective Attention',
    estimatedSeconds: 70,
    rules: [
      'A color word appears printed in a potentially conflicting ink color.',
      'Always choose the INK COLOR—never the word text.',
      'Color-blind cues pair every color with a distinct shape badge and short letter code.',
    ],
    controls: {
      keyboard: 'Press keys 1, 2, 3, or 4 corresponding to the four color options; Escape to pause.',
      touch: 'Tap the matching ink color button.',
    },
    science: {
      mechanism:
        'Based on the Stroop interference paradigm, engaging the anterior cingulate cortex to suppress automatic reading impulses.',
      realWorldBenefit:
        'Improves ability to stay focused on task-relevant details amidst distractions and competing cues.',
      measuredMetrics: 'Incongruent trial accuracy and conflict resolution latency (ms).',
    },
  },
  {
    id: 'flanker',
    pillar: 'attention',
    name: 'Flanker Arrow Dash',
    shortDesc: 'Respond with the direction of the center arrow while ignoring flanking arrows.',
    targetSkill: 'Focused Attention & Distractor Filtering',
    estimatedSeconds: 65,
    rules: [
      'Five arrows flash across the screen in congruent or incongruent arrangements.',
      'Indicate ONLY the direction of the center arrow.',
      'Higher levels introduce tighter response windows and higher incongruent ratios.',
    ],
    controls: {
      keyboard: 'Left / Right (and Up / Down at advanced levels) Arrow keys, or 1–4 hotkeys; Escape to pause.',
      touch: 'Tap the matching direction button.',
    },
    science: {
      mechanism:
        'Derived from the Eriksen Flanker Task, measuring executive attention and suppression of peripheral visual conflict.',
      realWorldBenefit:
        'Sharpens visual concentration in busy environments, driving awareness, and rapid scanning tasks.',
      measuredMetrics: 'Center-target accuracy and congruent vs. incongruent response time (ms).',
    },
  },
  {
    id: 'go-no-go',
    pillar: 'speed',
    name: 'Go / No-Go Reaction',
    shortDesc: 'React in milliseconds to target GO cues and withhold completely on NO-GO decoys.',
    targetSkill: 'Response Speed & Impulse Inhibition',
    estimatedSeconds: 75,
    rules: [
      'When the GO cue (Teal Circle / GO badge) appears, respond as fast as possible.',
      'When the NO-GO decoy (Amber Stop Octagon / HOLD badge) appears, do NOT press anything.',
      'Exact millisecond reaction time is recorded with performance.now(), alongside false-alarm rate.',
    ],
    controls: {
      keyboard: 'Press Space or Enter on GO cues only; Escape to pause.',
      touch: 'Tap the large central target pad on GO cues only.',
    },
    science: {
      mechanism:
        'Classic Go/No-Go motor inhibition task engaging fronto-striatal speed-accuracy tradeoff pathways.',
      realWorldBenefit:
        'Balances crisp reaction readiness with deliberate restraint against hasty errors.',
      measuredMetrics: 'Exact GO reaction time (ms), omission rate, and No-Go false alarms.',
    },
  },
  {
    id: 'symbol-pair',
    pillar: 'speed',
    name: 'Symbol Pair Match',
    shortDesc: 'Match target symbols to their paired digits in a 60-second processing sprint.',
    targetSkill: 'Visual Processing Speed & Associative Fluency',
    estimatedSeconds: 60,
    rules: [
      'Reference the top Symbol-to-Digit key bar.',
      'Select the digit matching the highlighted target symbol as rapidly and accurately as possible for 60 seconds.',
      'At Level 4 and above, the key periodically shuffles to prevent rote position guessing.',
    ],
    controls: {
      keyboard: 'Press number keys 1–6 (or 1–4 at early levels) to match immediately; Escape to pause.',
      touch: 'Tap the matching digit pad below the target symbol.',
    },
    science: {
      mechanism:
        'Inspired by the Symbol Digit Modalities Test (SDMT), a sensitive measure of visual scanning and information processing efficiency.',
      realWorldBenefit:
        'Enhances mental briskness when cross-referencing schedules, dashboards, codes, and structured tables.',
      measuredMetrics: 'Correct matches per 60s, accuracy %, and median match latency (ms).',
    },
  },
  {
    id: 'trail-making',
    pillar: 'flexibility',
    name: 'Trail Making Lite',
    shortDesc: 'Connect shuffled nodes in strict alternating order: 1 → A → 2 → B → 3 → C...',
    targetSkill: 'Alternating Set Shifting & Visual Search',
    estimatedSeconds: 80,
    rules: [
      'Start at 1, then A, then 2, then B, alternating numbers and letters until the final node.',
      'Incorrect taps deduct accuracy and flash a gentle correction without resetting your progress.',
      'Higher levels expand the node count and tighten spatial distribution.',
    ],
    controls: {
      keyboard: 'Use Tab / Arrow keys and Enter to select nodes, or click/tap directly; Escape to pause.',
      touch: 'Tap each node in alternating 1 → A → 2 → B order.',
    },
    science: {
      mechanism:
        'Adapted from Trail Making Test Part B, exercising executive set-shifting between numerical and alphabetical schemas.',
      realWorldBenefit:
        'Improves fluid switching between parallel checklists, threads, and competing workstreams.',
      measuredMetrics: 'Completion accuracy, error count, and average inter-node transition time (ms).',
    },
  },
  {
    id: 'rule-switcher',
    pillar: 'flexibility',
    name: 'Rule Switcher',
    shortDesc: 'Sort cards by COLOR or SHAPE according to a live top banner that shifts mid-round.',
    targetSkill: 'Cognitive Flexibility & Switch-Cost Reduction',
    estimatedSeconds: 75,
    rules: [
      'Check the top active rule banner before each response: MATCH BY COLOR or MATCH BY SHAPE.',
      'The rule switches unpredictably mid-session; adapt immediately.',
      'Color-blind mode displays clear pattern labels on every card and bin.',
    ],
    controls: {
      keyboard: 'Press keys 1, 2, 3, or 4 to sort into the matching bin; Escape to pause.',
      touch: 'Tap the target bin that matches the current active rule.',
    },
    science: {
      mechanism:
        'Rooted in dimensional card-sorting and task-switching paradigms, quantifying cognitive switch cost between rules.',
      realWorldBenefit:
        'Reduces mental friction when priorities, criteria, or context rules shift abruptly.',
      measuredMetrics: 'Overall accuracy, stay-trial latency, and switch-cost latency (ms).',
    },
  },
  {
    id: 'mental-rotation',
    pillar: 'spatial',
    name: 'Mental Rotation',
    shortDesc: 'Identify the exact 2D rotated block pattern among mirrored and altered distractors.',
    targetSkill: 'Spatial Visualization & Mental Transformation',
    estimatedSeconds: 85,
    rules: [
      'Study the reference block figure at the top.',
      'Choose which of the 4 candidate options is a true 90°, 180°, or 270° rotation—not a mirror flip or altered shape.',
      'Higher levels introduce larger grids and subtler asymmetric patterns.',
    ],
    controls: {
      keyboard: 'Press keys 1, 2, 3, or 4 to choose option A–D; Escape to pause.',
      touch: 'Tap the matching rotated figure card.',
    },
    science: {
      mechanism:
        'Inspired by Shepard-Metzler mental rotation studies, engaging superior parietal spatial-transformation networks.',
      realWorldBenefit:
        'Aids map orientation, geometric reasoning, packing/layout planning, and architectural visualization.',
      measuredMetrics: 'Discrimination accuracy and angular transformation latency (ms).',
    },
  },
  {
    id: 'pathfinder-maze',
    pillar: 'spatial',
    name: 'Pathfinder Maze',
    shortDesc: 'Memorize a revealed route across the grid, then trace it accurately under fog.',
    targetSkill: 'Spatial Route Memory & Mental Mapping',
    estimatedSeconds: 80,
    rules: [
      'A valid connected path from Start (S) to Finish (F) is briefly illuminated.',
      'Once fog covers the grid, trace the exact path step-by-step from Start to Finish.',
      'Higher levels enlarge the grid, lengthen the path, and shorten preview duration.',
    ],
    controls: {
      keyboard: 'Use Arrow keys to move step-by-step along the path from Start to Finish; Escape to pause.',
      touch: 'Tap adjacent tiles in order from Start to Finish.',
    },
    science: {
      mechanism:
        'Combines hippocampal cognitive mapping with visuospatial sketchpad retention under delayed recall.',
      realWorldBenefit:
        'Strengthens mental navigation, route recall, and spatial orientation in unfamiliar environments.',
      measuredMetrics: 'Step accuracy, route completion rate, and spatial recall latency (ms).',
    },
  },
];

export const GAME_MAP: Record<GameId, GameDefinition> = GAMES.reduce(
  (acc, game) => {
    acc[game.id] = game;
    return acc;
  },
  {} as Record<GameId, GameDefinition>
);

export function getGamesByPillar(pillar: Pillar): GameDefinition[] {
  return GAMES.filter((g) => g.pillar === pillar);
}

export function createDefaultLevels(): Record<GameId, number> {
  return {
    'sequence-grid': 1,
    'n-back': 1,
    stroop: 1,
    flanker: 1,
    'go-no-go': 1,
    'symbol-pair': 1,
    'trail-making': 1,
    'rule-switcher': 1,
    'mental-rotation': 1,
    'pathfinder-maze': 1,
  };
}

const GAME_TRANSLATIONS_HI: Record<
  GameId,
  Pick<GameDefinition, 'name' | 'shortDesc' | 'targetSkill' | 'rules' | 'controls' | 'science'>
> = {
  'sequence-grid': {
    name: 'क्रम ग्रिड (Sequence Grid)',
    shortDesc: 'चमकने वाले खानों का क्रम ध्यान से देखें और ठीक उसी क्रम में दबाएं।',
    targetSkill: 'दृश्य याददाश्त क्षमता',
    rules: [
      'जब खाने एक के बाद एक चमकें, तो उनका क्रम ध्यान से देखें।',
      '"आपकी बारी" दिखने पर ठीक उसी क्रम में खाने दबाएं।',
      'लेवल बढ़ने पर ग्रिड (3×3 से 5×5) और क्रम की लंबाई बढ़ती है।',
    ],
    controls: {
      keyboard: 'तीर (Arrow) कुंजियों से जाएं, Enter या Space से चुनें, Escape से रोकें।',
      touch: 'सही क्रम में हर खाने पर टैप करें।',
    },
    science: {
      mechanism: 'कोर्सी ब्लॉक-टैपिंग अभ्यास पर आधारित, जो मस्तिष्क के दृश्य याददाश्त हिस्से को सक्रिय करता है।',
      realWorldBenefit: 'कई चरणों वाले निर्देश, पढ़ाई के क्रम और रास्ते याद रखने में मदद करता है।',
      measuredMetrics: 'सटीकता %, क्रम की लंबाई और औसत प्रतिक्रिया समय (ms)।',
    },
  },
  'n-back': {
    name: 'एन-बैक मिलान (N-Back Match)',
    shortDesc: 'जब मौजूदा आकार-रंग ठीक N कदम पहले जैसा हो, तो मिलान (Match) दबाएं।',
    targetSkill: 'सक्रिय याददाश्त अद्यतन',
    rules: [
      'स्क्रीन पर लगातार आने वाले आकार और रंगों को ध्यान से देखें।',
      'यदि अभी दिख रहा आकार ठीक N कदम पहले जैसा है, तो MATCH दबाएं।',
      'अलग होने पर NO MATCH दबाएं — सटीकता और तेज़ी दोनों के अंक मिलते हैं।',
    ],
    controls: {
      keyboard: 'Match के लिए Space या 1, No Match के लिए 2 दबाएं; Escape से रोकें।',
      touch: 'Match या No Match बटन पर टैप करें।',
    },
    science: {
      mechanism: 'लगातार बदलती जानकारी को दिमाग में ताज़ा रखने और तुलना करने का अभ्यास कराता है।',
      realWorldBenefit: 'कक्षा में सुनकर समझने, गणित के सवाल हल करने और ध्यान केंद्रित रखने में सहायक।',
      measuredMetrics: 'सही मिलान दर, गलत अलार्म नियंत्रण और निर्णय समय (ms)।',
    },
  },
  stroop: {
    name: 'स्ट्रूप रंग चुनौती (Stroop)',
    shortDesc: 'लिखे हुए शब्द को नज़रअंदाज़ करें और केवल स्याही का रंग चुनें।',
    targetSkill: 'ध्यान नियंत्रण और भटकाव रोकना',
    rules: [
      'स्क्रीन पर किसी रंग का नाम किसी दूसरे रंग की स्याही में लिखा दिखेगा।',
      'हमेशा स्याही का रंग चुनें — लिखे हुए शब्द पर न जाएं।',
      'रंग-पहचान मोड में हर रंग के साथ अलग आकार (●, ■, ▲, ◆) भी दिखता है।',
    ],
    controls: {
      keyboard: 'चार रंगों के लिए 1, 2, 3 या 4 कुंजी दबाएं; Escape से रोकें।',
      touch: 'सही स्याही के रंग वाले बटन पर टैप करें।',
    },
    science: {
      mechanism: 'स्ट्रूप प्रभाव पर आधारित, जो दिमाग को गलत आदत रोककर सही ध्यान लगाने की ट्रेनिंग देता है।',
      realWorldBenefit: 'शोर या भटकाव के बीच सही जानकारी पर ध्यान बनाए रखने की क्षमता बढ़ाता है।',
      measuredMetrics: 'विरोधी रंग सटीकता % और सही निर्णय समय (ms)।',
    },
  },
  flanker: {
    name: 'तीर दिशा दौड़ (Flanker)',
    shortDesc: 'आसपास के तीरों को छोड़कर केवल बीच वाले तीर की दिशा बताएं।',
    targetSkill: 'केंद्रित ध्यान और भटकाव फ़िल्टर',
    rules: [
      'स्क्रीन पर पाँच तीर एक साथ दिखाई देंगे।',
      'केवल बिल्कुल बीच वाले तीर की दिशा चुनें।',
      'ऊँचे लेवल पर तीर ज़्यादा तेज़ और उल्टे क्रम में आते हैं।',
    ],
    controls: {
      keyboard: 'बाएँ/दाएँ (या ऊपर/नीचे) तीर कुंजियाँ दबाएं; Escape से रोकें।',
      touch: 'सही दिशा वाले बटन पर टैप करें।',
    },
    science: {
      mechanism: 'एरिक्सन फ़्लैंकर अभ्यास से प्रेरित, जो केंद्रित ध्यान और बाहरी भटकाव रोकने का प्रशिक्षण देता है।',
      realWorldBenefit: 'भीड़भाड़ में सही चीज़ जल्दी पहचानने और पढ़ाई में ध्यान टिकाने में सहायक।',
      measuredMetrics: 'बीच के तीर की सटीकता % और प्रतिक्रिया समय (ms)।',
    },
  },
  'go-no-go': {
    name: 'चलो / रुको रफ़्तार (Go / No-Go)',
    shortDesc: 'हरे GO संकेत पर तुरंत दबाएं और लाल/रोको NO-GO संकेत पर हाथ रोक लें।',
    targetSkill: 'तेज़ प्रतिक्रिया और आवेग नियंत्रण',
    rules: [
      'जब हरा GO गोला दिखे, तो जितनी जल्दी हो सके दबाएं।',
      'जब NO-GO / रुको संकेत दिखे, तो कुछ भी न दबाएं।',
      'सटीक मिलीसेकंड रफ़्तार और गलत दबाव दोनों मापे जाते हैं।',
    ],
    controls: {
      keyboard: 'केवल GO संकेत पर Space या Enter दबाएं; Escape से रोकें।',
      touch: 'केवल GO संकेत पर बड़े मध्य बटन पर टैप करें।',
    },
    science: {
      mechanism: 'प्रतिक्रिया गति और गलत आवेग को रोकने की दिमागी क्षमता को संतुलित करता है।',
      realWorldBenefit: 'जल्दबाज़ी में होने वाली गलतियों को कम करता है और सतर्कता बढ़ाता है।',
      measuredMetrics: 'GO प्रतिक्रिया समय (ms), छूटे लक्ष्य और गलत टैप।',
    },
  },
  'symbol-pair': {
    name: 'चिह्न-अंक मिलान (Symbol Pair)',
    shortDesc: '60 सेकंड में ऊपर की कुंजी देखकर हर चिह्न का सही अंक जल्दी चुनें।',
    targetSkill: 'देखने और सोचने की रफ़्तार',
    rules: [
      'ऊपर दी गई चिह्न और अंक की तालिका देखें।',
      '60 सेकंड में बीच में दिखने वाले चिह्न का सही अंक जल्दी चुनें।',
      'ऊँचे लेवल पर तालिका बीच-बीच में बदलती रहती है।',
    ],
    controls: {
      keyboard: 'तुरंत मिलान के लिए 1–9 अंक कुंजियाँ दबाएं; Escape से रोकें।',
      touch: 'नीचे दिए सही अंक बटन पर टैप करें।',
    },
    science: {
      mechanism: 'सिंबल डिजिट टेस्ट से प्रेरित, जो सूचना प्रोसेसिंग की रफ़्तार बढ़ाता है।',
      realWorldBenefit: 'तालिका पढ़ने, परीक्षा में तेज़ उत्तर चुनने और पैटर्न मिलाने में उपयोगी।',
      measuredMetrics: '60 सेकंड में सही मिलान, सटीकता % और औसत समय (ms)।',
    },
  },
  'trail-making': {
    name: 'क्रम जोड़ो (Trail Making)',
    shortDesc: 'बिखरे हुए गोलों को बारी-बारी क्रम में जोड़ें: 1 → A → 2 → B → 3 → C...',
    targetSkill: 'लचीली सोच और दृश्य खोज',
    rules: [
      '1 से शुरू करें, फिर A, फिर 2, फिर B — अंक और अक्षर बारी-बारी चुनें।',
      'गलत टैप पर प्रगति नहीं मिटती, बस सटीकता थोड़ी कम होती है।',
      'ऊँचे लेवल पर अधिक गोले और कठिन व्यवस्था मिलती है।',
    ],
    controls: {
      keyboard: 'Tab / Arrow कुंजी और Enter से चुनें या सीधा क्लिक करें; Escape से रोकें।',
      touch: '1 → A → 2 → B के क्रम में हर गोले पर टैप करें।',
    },
    science: {
      mechanism: 'ट्रेल मेकिंग टेस्ट से प्रेरित, जो अंक और अक्षर के बीच तेज़ी से स्विच करने की क्षमता बढ़ाता है।',
      realWorldBenefit: 'एक साथ कई काम या विषयों के बीच आसानी से ध्यान बदलने में मददगार।',
      measuredMetrics: 'सटीकता %, त्रुटियाँ और अगले चरण तक औसत समय (ms)।',
    },
  },
  'rule-switcher': {
    name: 'नियम बदलो (Rule Switcher)',
    shortDesc: 'ऊपर लिखे नियम (रंग या आकार) के अनुसार कार्ड मिलाएं — नियम बीच में बदल सकता है।',
    targetSkill: 'मानसिक लचीलापन',
    rules: [
      'हर सवाल से पहले ऊपर का नियम पढ़ें: रंग से मिलाएं या आकार से मिलाएं।',
      'खेल के बीच में नियम अचानक बदल सकता है — तुरंत नए नियम पर आ जाएं।',
      'रंग-पहचान मोड में हर कार्ड पर साफ लेबल दिखता है।',
    ],
    controls: {
      keyboard: 'सही बॉक्स चुनने के लिए 1, 2, 3 या 4 दबाएं; Escape से रोकें।',
      touch: 'वर्तमान नियम से मेल खाने वाले बॉक्स पर टैप करें।',
    },
    science: {
      mechanism: 'कार्ड-सॉर्टिंग और नियम बदलने के अभ्यास से मस्तिष्क की लचीली सोच मजबूत होती है।',
      realWorldBenefit: 'परिस्थिति या नियम बदलने पर बिना उलझे तुरंत सही फैसला लेने में सहायक।',
      measuredMetrics: 'कुल सटीकता % और नियम बदलने पर लगा अतिरिक्त समय (ms)।',
    },
  },
  'mental-rotation': {
    name: 'आकार घुमाव (Mental Rotation)',
    shortDesc: 'ऊपर दिए ब्लॉक आकार का सही घुमाया हुआ रूप 4 विकल्पों में से पहचानें।',
    targetSkill: 'स्थानिक कल्पना और आकार समझ',
    rules: [
      'ऊपर दिख रहे मुख्य ब्लॉक आकार को ध्यान से देखें।',
      'नीचे के 4 विकल्पों में से वह चुनें जो सिर्फ घुमाने (90°/180°/270°) से बना हो, पलटा (mirror) न हो।',
      'ऊँचे लेवल पर बड़े और कठिन आकार मिलते हैं।',
    ],
    controls: {
      keyboard: 'विकल्प चुनने के लिए 1, 2, 3 या 4 दबाएं; Escape से रोकें।',
      touch: 'सही घुमाए हुए आकार कार्ड पर टैप करें।',
    },
    science: {
      mechanism: 'शेपर्ड-मेट्ज़लर मानसिक घुमाव अभ्यास पर आधारित, जो ज्यामिति और स्थानिक सोच को निखारता है।',
      realWorldBenefit: 'नक्शे समझने, ज्यामिति (Geometry) और विज्ञान के चित्र समझने में मदद करता है।',
      measuredMetrics: 'सही पहचान दर % और घुमाव निर्णय समय (ms)।',
    },
  },
  'pathfinder-maze': {
    name: 'रास्ता खोजो (Pathfinder Maze)',
    shortDesc: 'थोड़ी देर दिखने वाला रास्ता याद करें और धुंध छाने के बाद सही रास्ता बनाएं।',
    targetSkill: 'रास्ता याददाश्त और स्थानिक नक्शा',
    rules: [
      'शुरू (S) से अंत (F) तक चमकने वाला रास्ता ध्यान से याद करें।',
      'रास्ता छिप जाने के बाद S से F तक ठीक उसी रास्ते पर एक-एक खाना आगे बढ़ें।',
      'ऊँचे लेवल पर बड़ा ग्रिड, लंबा रास्ता और कम देखने का समय मिलता है।',
    ],
    controls: {
      keyboard: 'S से F तक चलने के लिए Arrow कुंजियों का उपयोग करें; Escape से रोकें।',
      touch: 'S से F तक क्रम से अगले खाने पर टैप करें।',
    },
    science: {
      mechanism: 'स्थानिक मानचित्र और दृश्य याददाश्त को एक साथ मजबूत करता है।',
      realWorldBenefit: 'रास्ते याद रखने, दिशा की समझ और योजना बनाने में लाभकारी।',
      measuredMetrics: 'कदम सटीकता %, रास्ता पूर्णता और औसत याद समय (ms)।',
    },
  },
};

export function getLocalizedGame(gameId: GameId, locale: LocaleCode = 'en'): GameDefinition {
  const base = GAME_MAP[gameId];
  if (locale !== 'hi') return base;
  return {
    ...base,
    ...GAME_TRANSLATIONS_HI[gameId],
  };
}

export function getLocalizedGames(locale: LocaleCode = 'en'): GameDefinition[] {
  if (locale !== 'hi') return GAMES;
  return GAMES.map((g) => getLocalizedGame(g.id, 'hi'));
}
