import type { LocaleCode } from '../../types/cognitive';
import type { IqQuestion } from '../../types/iq';

interface VerbalSeed {
  level: number;
  ruleFamily: string;
  prompt: string;
  options: [string, string, string, string, string, string];
  correctIndex: number;
  summary: string;
  steps: string[];
}

const VERBAL_BANK: VerbalSeed[] = [
  // Levels 1–3: Core Analogies & Odd-One-Out
  {
    level: 1,
    ruleFamily: 'Functional Analogy',
    prompt: 'THERMOMETER is to TEMPERATURE as COMPASS is to:',
    options: ['Direction', 'Altitude', 'Pressure', 'Velocity', 'Distance', 'Latitude'],
    correctIndex: 0,
    summary: 'A thermometer measures temperature; a compass indicates direction.',
    steps: [
      'Identify the pair relationship: Instrument → Property it determines.',
      'Thermometer determines temperature.',
      'Compass determines cardinal direction.',
    ],
  },
  {
    level: 1,
    ruleFamily: 'Category Odd-One-Out',
    prompt: 'Which word does NOT belong with the others?',
    options: ['Copper', 'Iron', 'Granite', 'Aluminum', 'Silver', 'Nickel'],
    correctIndex: 2,
    summary: 'Granite is an igneous rock; all other five options are metallic elements.',
    steps: [
      'Group common traits: Copper, Iron, Aluminum, Silver, and Nickel are pure metals.',
      'Granite is a composite rock, not a metal element.',
    ],
  },
  {
    level: 2,
    ruleFamily: 'Part-to-Whole Analogy',
    prompt: 'STANZA is to POEM as CHAPTER is to:',
    options: ['Sentence', 'Novel', 'Author', 'Library', 'Glossary', 'Margin'],
    correctIndex: 1,
    summary: 'A stanza is a major structural division of a poem, just as a chapter divides a novel.',
    steps: [
      'Map structural hierarchy: Sub-unit → Complete work.',
      'Poems are divided into stanzas; novels are divided into chapters.',
    ],
  },
  {
    level: 2,
    ruleFamily: 'Deductive Ordering',
    prompt: 'Maya is taller than Liam. Liam is taller than Noah. Which statement MUST be true?',
    options: [
      'Noah is taller than Maya',
      'Maya is taller than Noah',
      'Maya and Noah are the same height',
      'Liam is the tallest of the three',
      'Noah is taller than Liam',
      'Cannot be determined from the premises',
    ],
    correctIndex: 1,
    summary: 'By transitive logic (Maya > Liam > Noah), Maya must be taller than Noah.',
    steps: [
      'Premise 1: Maya > Liam.',
      'Premise 2: Liam > Noah.',
      'Transitive deduction: Maya > Liam > Noah, so Maya > Noah.',
    ],
  },
  {
    level: 3,
    ruleFamily: 'Antonym & Degree Analogy',
    prompt: 'SCARCE is to ABUNDANT as FRAGILE is to:',
    options: ['Brittle', 'Resilient', 'Delicate', 'Hollow', 'Slender', 'Flexible'],
    correctIndex: 1,
    summary: 'Scarce and abundant are direct antonyms; resilient is the strongest antonym of fragile.',
    steps: [
      'Recognize opposite relationship: Scarce ↔ Abundant.',
      'Eliminate synonyms of fragile (Brittle, Delicate).',
      'Resilient denotes durability under stress — the direct opposite of fragile.',
    ],
  },
  {
    level: 3,
    ruleFamily: 'Classification Logic',
    prompt: 'Which term does NOT belong in this geometric set?',
    options: ['Cube', 'Sphere', 'Cylinder', 'Hexagon', 'Pyramid', 'Cone'],
    correctIndex: 3,
    summary: 'Hexagon is a 2D plane polygon; the other five are 3D solids.',
    steps: [
      'Cube, Sphere, Cylinder, Pyramid, and Cone all have volume (3D).',
      'Hexagon is flat (2D), making it the structural outlier.',
    ],
  },
  // Levels 4–6: Syllogisms & Abstract Relations
  {
    level: 4,
    ruleFamily: 'Categorical Syllogism',
    prompt: 'All astronomers study celestial bodies. Some physicists are astronomers. Therefore:',
    options: [
      'All physicists study celestial bodies',
      'No physicists study celestial bodies',
      'Some physicists study celestial bodies',
      'All people who study celestial bodies are physicists',
      'No astronomers are physicists',
      'Only astronomers are physicists',
    ],
    correctIndex: 2,
    summary: 'Because the subset of physicists who are astronomers inherits the property of all astronomers, some physicists study celestial bodies.',
    steps: [
      'Premise 1: Astronomers ⊆ Celestial-body researchers.',
      'Premise 2: Physicists ∩ Astronomers ≠ ∅.',
      'Conclusion: That overlapping group of physicists must study celestial bodies.',
    ],
  },
  {
    level: 4,
    ruleFamily: 'Cause-and-Effect Analogy',
    prompt: 'DROUGHT is to FAMINE as FRICTION is to:',
    options: ['Gravity', 'Heat', 'Inertia', 'Vacuum', 'Momentum', 'Magnetism'],
    correctIndex: 1,
    summary: 'Prolonged drought leads to famine; sustained friction generates heat.',
    steps: [
      'Identify causal relation: Mechanism → Direct physical consequence.',
      'Friction converts kinetic energy directly into thermal energy (heat).',
    ],
  },
  {
    level: 5,
    ruleFamily: 'Conditional Contrapositive',
    prompt: 'If a circuit has no power, its status LED stays off. The status LED is currently ON. What must follow?',
    options: [
      'The circuit has no power',
      'The circuit has power',
      'The LED is broken',
      'The circuit is running on battery only',
      'Voltage is dropping rapidly',
      'Nothing can be deduced',
    ],
    correctIndex: 1,
    summary: 'By contrapositive (P → Q implies ¬Q → ¬P), an illuminated LED guarantees the circuit has power.',
    steps: [
      'Rule: No power (P) → LED off (Q).',
      'Observed: LED is ON (¬Q).',
      'Contrapositive deduction: Not(No power) = The circuit has power (¬P).',
    ],
  },
  {
    level: 5,
    ruleFamily: 'Abstract Analogy',
    prompt: 'BLUEPRINT is to ARCHITECT as SCORE is to:',
    options: ['Conductor', 'Composer', 'Audience', 'Auditorium', 'Instrument', 'Critique'],
    correctIndex: 1,
    summary: 'An architect authors a blueprint; a composer authors a musical score.',
    steps: [
      'Relationship: Design specification → Creator.',
      'Eliminate interpreter (Conductor) vs. creator (Composer).',
      'Composer creates the score, matching Architect → Blueprint.',
    ],
  },
  {
    level: 6,
    ruleFamily: 'Semantic Precision Odd-One-Out',
    prompt: 'Which concept does NOT share the core logical property of the others?',
    options: ['Axiom', 'Postulate', 'Hypothesis', 'Premise', 'Assumption', 'Proof'],
    correctIndex: 5,
    summary: 'Proof is a derived verification; the other five are starting points or unproven propositions.',
    steps: [
      'Axiom, Postulate, Hypothesis, Premise, and Assumption serve as inputs/propositions prior to demonstration.',
      'Proof is the deductive demonstration itself, making it the outlier.',
    ],
  },
  {
    level: 6,
    ruleFamily: 'Quantifier Negation',
    prompt: 'What is the exact logical negation of: "Every module passed the stress test"?',
    options: [
      'No module passed the stress test',
      'At least one module failed the stress test',
      'Most modules failed the stress test',
      'Only one module passed the stress test',
      'Every module failed the stress test',
      'Half of the modules failed the stress test',
    ],
    correctIndex: 1,
    summary: 'The negation of a universal statement ("All X are Y") is an existential counterexample ("At least one X is not Y").',
    steps: [
      'Universal claim: ∀x, Passed(x).',
      'Logical negation: ¬(∀x, Passed(x)) ≡ ∃x, ¬Passed(x).',
      'In plain English: At least one module failed the stress test.',
    ],
  },
  // Levels 7–10: High-Order Deductive & Structural Logic
  {
    level: 7,
    ruleFamily: 'Necessary vs. Sufficient Logic',
    prompt: 'Only certified analysts may enter Vault B. Elena is inside Vault B. Which conclusion is guaranteed?',
    options: [
      'All certified analysts are inside Vault B',
      'Elena is a certified analyst',
      'Elena designed Vault B',
      'No other analysts are certified',
      'Certification guarantees entry to all vaults',
      'Elena may or may not be certified',
    ],
    correctIndex: 1,
    summary: '"Only A may B" translates to "If B, then A." Since Elena is in Vault B, she must be a certified analyst.',
    steps: [
      'Translate "Only certified analysts may enter Vault B" → Entered(x) ⇒ Certified(x).',
      'Observed: Entered(Elena).',
      'Modus Ponens guarantees Certified(Elena).',
    ],
  },
  {
    level: 7,
    ruleFamily: 'Higher-Order Analogy',
    prompt: 'EPILOGUE is to NARRATIVE as CODA is to:',
    options: ['Overture', 'Symphony', 'Metronome', 'Tempo', 'Rehearsal', 'Harmony'],
    correctIndex: 1,
    summary: 'An epilogue is the concluding section of a narrative; a coda is the concluding passage of a symphony.',
    steps: [
      'Relationship: Concluding structural passage → Larger artistic work.',
      'Overture is an opening (distractor); Symphony is the full work.',
    ],
  },
  {
    level: 8,
    ruleFamily: 'Set Exclusion Syllogism',
    prompt: 'No synthetic polymers are biodegradable in 30 days. All Bio-X trays are biodegradable in 30 days. Therefore:',
    options: [
      'Some Bio-X trays are synthetic polymers',
      'All biodegradable items are Bio-X trays',
      'No Bio-X tray is a synthetic polymer',
      'Some synthetic polymers are Bio-X trays',
      'Bio-X trays degrade in under 10 days',
      'Synthetic polymers are cheaper than Bio-X',
    ],
    correctIndex: 2,
    summary: 'Since Bio-X trays sit entirely inside the 30-day biodegradable set, which is disjoint from synthetic polymers, no Bio-X tray can be a synthetic polymer.',
    steps: [
      'Synthetic ∩ Biodegradable30 = ∅.',
      'Bio-X ⊆ Biodegradable30.',
      'Therefore Bio-X ∩ Synthetic = ∅ (No Bio-X tray is a synthetic polymer).',
    ],
  },
  {
    level: 9,
    ruleFamily: 'Relational Ordering Logic',
    prompt: 'Five files (P, Q, R, S, T) are queued. P runs before Q. R runs immediately after T. S runs last. Q runs before T. Which file runs THIRD?',
    options: ['P', 'Q', 'R', 'S', 'T', 'Cannot be determined'],
    correctIndex: 4,
    summary: 'The only valid 5-item order is P → Q → T → R → S, placing T in the third position.',
    steps: [
      'Place S at position 5 (runs last).',
      'Order chain: P < Q < T, and T is immediately followed by R → P, Q, T, R.',
      'Combined exact order: 1:P, 2:Q, 3:T, 4:R, 5:S → Third file is T.',
    ],
  },
  {
    level: 10,
    ruleFamily: 'Truth-Teller Deduction',
    prompt: 'Exactly ONE of three boxes (Red, Blue, Green) holds a key. Red says: "Not in Blue." Blue says: "In Green." Green says: "Not here." If exactly ONE statement is TRUE, where is the key?',
    options: ['Red Box', 'Blue Box', 'Green Box', 'Both Red and Blue', 'None of the boxes', 'Insufficient information'],
    correctIndex: 1,
    summary: 'Testing all three locations reveals only Blue Box produces exactly one true statement (Green’s statement "Not here").',
    steps: [
      'If in Red: Red=True ("Not in Blue"), Blue=False, Green=True ("Not here") → 2 True (invalid).',
      'If in Green: Red=True, Blue=True, Green=False → 2 True (invalid).',
      'If in Blue: Red=False, Blue=False, Green=True → Exactly 1 True! Key is in Blue Box.',
    ],
  },
];

const KIDS_VERBAL_BANK: VerbalSeed[] = [
  {
    level: 1,
    ruleFamily: 'Animal Friends Analogy',
    prompt: 'PUPPY is to DOG as KITTEN is to:',
    options: ['Cat', 'Bird', 'Rabbit', 'Fish', 'Duck', 'Frog'],
    correctIndex: 0,
    summary: 'Great thinking! A puppy grows up into a dog, and a kitten grows up into a cat.',
    steps: [
      'Spot the connection: Baby animal → Grown-up animal.',
      'A puppy is a baby dog.',
      'A kitten is a baby cat!',
    ],
  },
  {
    level: 1,
    ruleFamily: 'Fun Odd-One-Out',
    prompt: 'Which one does NOT belong in the fruit basket?',
    options: ['Apple', 'Banana', 'Carrot', 'Orange', 'Grape', 'Mango'],
    correctIndex: 2,
    summary: 'Nice catch! A carrot is a crunchy root vegetable, while the other five are fruits.',
    steps: [
      'Look at what most items have in common: Apple, Banana, Orange, Grape, and Mango are all fruits.',
      'Carrot is a vegetable, so it is the odd one out!',
    ],
  },
  {
    level: 2,
    ruleFamily: 'Everyday Tool Analogy',
    prompt: 'PENCIL is to WRITE as SCISSORS are to:',
    options: ['Cut', 'Paint', 'Glue', 'Read', 'Fold', 'Erase'],
    correctIndex: 0,
    summary: 'Spot on! You use a pencil to write, and you use scissors to cut.',
    steps: [
      'Think about what each tool does: Tool → Action.',
      'Pencil is used to write.',
      'Scissors are used to cut!',
    ],
  },
  {
    level: 2,
    ruleFamily: 'Opposite Words',
    prompt: 'HOT is to COLD as FAST is to:',
    options: ['Quick', 'Slow', 'Loud', 'Tall', 'Warm', 'Bright'],
    correctIndex: 1,
    summary: 'Awesome! Hot and cold are opposites, just like fast and slow.',
    steps: [
      'Hot and cold mean the exact opposite of each other.',
      'The opposite of fast is slow!',
    ],
  },
  {
    level: 3,
    ruleFamily: 'Line-Up Logic',
    prompt: 'Sam finished the race ahead of Leo. Leo finished ahead of Mia. Who finished FIRST?',
    options: ['Sam', 'Leo', 'Mia', 'Both Leo and Mia', 'Sam and Mia tied', 'We cannot tell'],
    correctIndex: 0,
    summary: 'Well done! Putting them in order gives Sam → Leo → Mia, so Sam finished first.',
    steps: [
      'Clue 1: Sam is ahead of Leo (Sam → Leo).',
      'Clue 2: Leo is ahead of Mia (Leo → Mia).',
      'Put them together: Sam → Leo → Mia. Sam is first!',
    ],
  },
  {
    level: 3,
    ruleFamily: 'Part-to-Whole',
    prompt: 'WHEEL is to BICYCLE as WING is to:',
    options: ['Airplane', 'Road', 'Helmet', 'Cloud', 'Sky', 'Anchor'],
    correctIndex: 0,
    summary: 'Great match! A wheel is a key part of a bicycle, and a wing is a key part of an airplane.',
    steps: [
      'Find the pattern: Important part → Whole vehicle.',
      'A bicycle uses wheels to roll; an airplane uses wings to fly!',
    ],
  },
  {
    level: 4,
    ruleFamily: 'Nature Pattern',
    prompt: 'Which one does NOT belong with the others?',
    options: ['Sun', 'Moon', 'Star', 'Planet', 'Submarine', 'Comet'],
    correctIndex: 4,
    summary: 'Sharp eyes! A submarine travels under the ocean, while the other five are found in space.',
    steps: [
      'Sun, Moon, Star, Planet, and Comet are all in outer space.',
      'A submarine is a boat that goes underwater, so it is the odd one out!',
    ],
  },
  {
    level: 5,
    ruleFamily: 'Habitat Match',
    prompt: 'BIRD is to NEST as BEE is to:',
    options: ['Hive', 'Flower', 'Honey', 'Pond', 'Cave', 'Leaf'],
    correctIndex: 0,
    summary: 'Way to go! Birds build a nest as their home, and bees live together in a hive.',
    steps: [
      'Connect Animal → Home.',
      'A bird lives in a nest.',
      'A bee lives in a hive!',
    ],
  },
  {
    level: 6,
    ruleFamily: 'Smart Clue Detective',
    prompt: 'All penguins are birds. Pingu is a penguin. Which sentence MUST be true?',
    options: [
      'Pingu can fly high in the sky',
      'Pingu is a bird',
      'All birds are penguins',
      'Pingu lives in the desert',
      'No birds can swim',
      'Pingu is a fish',
    ],
    correctIndex: 1,
    summary: 'Super detective work! Since every penguin is a bird and Pingu is a penguin, Pingu must be a bird.',
    steps: [
      'Rule 1: Every penguin belongs to the bird group.',
      'Rule 2: Pingu is a penguin.',
      'So Pingu definitely belongs to the bird group too!',
    ],
  },
  {
    level: 7,
    ruleFamily: 'Backpack Riddle',
    prompt: 'Four friends put their backpacks in a row: Red is first, Blue is last, and Green is right next to Red. Where is Yellow?',
    options: [
      '1st spot',
      '2nd spot',
      '3rd spot',
      '4th spot',
      'Next to Red',
      'Not in the row',
    ],
    correctIndex: 2,
    summary: 'Brilliant! The exact row is Red (1st), Green (2nd), Yellow (3rd), Blue (4th).',
    steps: [
      'Put Red in spot 1 and Blue in spot 4.',
      'Green is right next to Red, so Green must be in spot 2.',
      'Only spot 3 is left — that is where Yellow goes!',
    ],
  },
];

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

const VERBAL_BANK_HI: VerbalSeed[] = [
  {
    level: 1,
    ruleFamily: 'उपयोग संबंध (Analogy)',
    prompt: 'जैसे थर्मामीटर से तापमान मापा जाता है, वैसे ही कम्पास (दिक्सूचक) से क्या पता चलता है?',
    options: ['दिशा', 'ऊँचाई', 'वज़न', 'रफ़्तार', 'दूरी', 'समय'],
    correctIndex: 0,
    summary: 'थर्मामीटर तापमान बताता है, और कम्पास सही दिशा (उत्तर-दक्षिण) बताता है।',
    steps: [
      'रिश्ता पहचानें: यंत्र → उससे क्या पता चलता है।',
      'थर्मामीटर से तापमान पता चलता है।',
      'कम्पास से दिशा पता चलती है।',
    ],
  },
  {
    level: 1,
    ruleFamily: 'अलग शब्द चुनें',
    prompt: 'इनमें से कौन-सा शब्द बाकी सबसे अलग है?',
    options: ['ताँबा', 'लोहा', 'ग्रेनाइट पत्थर', 'एल्युमिनियम', 'चाँदी', 'पीतल'],
    correctIndex: 2,
    summary: 'ग्रेनाइट एक पत्थर है, जबकि बाकी पाँचों धातु (Metals) हैं।',
    steps: [
      'ताँबा, लोहा, एल्युमिनियम, चाँदी और पीतल सभी धातुएँ हैं।',
      'ग्रेनाइट पत्थर है, इसलिए यही अलग है।',
    ],
  },
  {
    level: 2,
    ruleFamily: 'हिस्सा और पूरा (Part-to-Whole)',
    prompt: 'जैसे पन्ना किताब का हिस्सा है, वैसे ही कमरा किसका हिस्सा है?',
    options: ['खिड़की', 'घर', 'दरवाज़ा', 'छत', 'चाबी', 'सड़क'],
    correctIndex: 1,
    summary: 'कई पन्नों से किताब बनती है, वैसे ही कई कमरों से घर बनता है।',
    steps: [
      'छोटा हिस्सा → बड़ी चीज़ का रिश्ता समझें।',
      'पन्ना किताब का हिस्सा है; कमरा घर का हिस्सा है।',
    ],
  },
  {
    level: 2,
    ruleFamily: 'क्रम का तर्क',
    prompt: 'मीरा, रोहन से लंबी है। रोहन, अमन से लंबा है। कौन-सी बात पक्की सही है?',
    options: [
      'अमन, मीरा से लंबा है',
      'मीरा, अमन से लंबी है',
      'मीरा और अमन बराबर हैं',
      'रोहन सबसे लंबा है',
      'अमन, रोहन से लंबा है',
      'कुछ कहा नहीं जा सकता',
    ],
    correctIndex: 1,
    summary: 'क्योंकि मीरा > रोहन > अमन है, इसलिए मीरा पक्का अमन से लंबी है।',
    steps: [
      'तथ्य 1: मीरा > रोहन।',
      'तथ्य 2: रोहन > अमन।',
      'इसलिए क्रम है: मीरा > रोहन > अमन — यानी मीरा, अमन से लंबी है।',
    ],
  },
  {
    level: 3,
    ruleFamily: 'विलोम संबंध',
    prompt: 'जैसे "कम" का उल्टा "ज़्यादा" है, वैसे ही "नाज़ुक" का उल्टा क्या होगा?',
    options: ['कमज़ोर', 'मज़बूत', 'पतला', 'हल्का', 'छोटा', 'कोमल'],
    correctIndex: 1,
    summary: 'कम और ज़्यादा एक-दूसरे के उल्टे शब्द हैं; वैसे ही नाज़ुक का उल्टा मज़बूत होता है।',
    steps: [
      'कम ↔ ज़्यादा (विलोम शब्द)।',
      'नाज़ुक का अर्थ आसानी से टूटने वाला होता है, इसका उल्टा "मज़बूत" है।',
    ],
  },
  {
    level: 3,
    ruleFamily: 'आकृति वर्गीकरण',
    prompt: 'इन आकृतियों में से कौन-सी एक आकृति बाकी से अलग है?',
    options: ['घन (Cube)', 'गोला (Sphere)', 'बेलन (Cylinder)', 'षट्भुज (Hexagon)', 'शंकु (Cone)', 'पिरामिड'],
    correctIndex: 3,
    summary: 'षट्भुज एक समतल (2D) आकृति है, जबकि बाकी पाँच ठोस (3D) आकृतियाँ हैं।',
    steps: [
      'घन, गोला, बेलन, शंकु और पिरामिड सभी ठोस 3D आकार हैं।',
      'षट्भुज केवल कागज़ पर बना समतल (2D) आकार है।',
    ],
  },
  {
    level: 4,
    ruleFamily: 'कारण और परिणाम',
    prompt: 'जैसे सूखा पड़ने से अकाल आता है, वैसे ही घर्षण (रगड़) से क्या पैदा होता है?',
    options: ['गुरुत्व', 'गर्मी (ऊष्मा)', 'हवा', 'बारिश', 'बर्फ़', 'छाया'],
    correctIndex: 1,
    summary: 'सूखे का सीधा परिणाम अकाल है; वैसे ही दो चीज़ों के रगड़ने से गर्मी पैदा होती है।',
    steps: [
      'कारण → परिणाम का संबंध पहचानें।',
      'हाथ या पत्थर रगड़ने पर घर्षण से ऊष्मा (गर्मी) निकलती है।',
    ],
  },
  {
    level: 5,
    ruleFamily: 'तर्क वाक्य (Syllogism)',
    prompt: 'सभी शिक्षक पढ़े-लिखे हैं। कुछ खिलाड़ी शिक्षक हैं। इससे क्या पक्का निष्कर्ष निकलता है?',
    options: [
      'सभी खिलाड़ी शिक्षक हैं',
      'कोई खिलाड़ी पढ़ा-लिखा नहीं है',
      'कुछ खिलाड़ी पढ़े-लिखे हैं',
      'सभी पढ़े-लिखे लोग खिलाड़ी हैं',
      'कोई शिक्षक खिलाड़ी नहीं है',
      'केवल खिलाड़ी ही शिक्षक हैं',
    ],
    correctIndex: 2,
    summary: 'जो खिलाड़ी शिक्षक हैं, वे सभी शिक्षकों की तरह पढ़े-लिखे भी होंगे। इसलिए कुछ खिलाड़ी पढ़े-लिखे हैं।',
    steps: [
      'नियम 1: सभी शिक्षक → पढ़े-लिखे।',
      'नियम 2: कुछ खिलाड़ी → शिक्षक हैं।',
      'निष्कर्ष: वे खिलाड़ी जो शिक्षक हैं, पक्का पढ़े-लिखे हैं।',
    ],
  },
  {
    level: 6,
    ruleFamily: 'शर्त वाला तर्क',
    prompt: 'यदि बिजली नहीं होती, तो बल्ब बंद रहता है। अभी बल्ब जल रहा है। इसका क्या मतलब है?',
    options: [
      'बिजली नहीं है',
      'बिजली आ रही है',
      'बल्ब खराब है',
      'स्विच टूटा है',
      'बाहर अंधेरा है',
      'कुछ पता नहीं चल सकता',
    ],
    correctIndex: 1,
    summary: 'बिजली न होने पर बल्ब नहीं जल सकता। बल्ब जल रहा है, यानी बिजली पक्का आ रही है।',
    steps: [
      'नियम: बिजली नहीं → बल्ब बंद।',
      'अभी देखा: बल्ब चालू है।',
      'उल्टा निष्कर्ष: इसका मतलब बिजली आ रही है।',
    ],
  },
  {
    level: 8,
    ruleFamily: 'कतार और क्रम तर्क',
    prompt: 'पाँच छात्र (P, Q, R, S, T) लाइन में खड़े हैं। P, Q से आगे है। R ठीक T के पीछे है। S सबसे आखिरी है। Q, T से आगे है। तीसरे स्थान पर कौन है?',
    options: ['P', 'Q', 'R', 'S', 'T', 'पता नहीं चल सकता'],
    correctIndex: 4,
    summary: 'एकमात्र सही क्रम P → Q → T → R → S बनता है, इसलिए तीसरे स्थान पर T है।',
    steps: [
      'S सबसे पीछे (5वें स्थान) पर है।',
      'क्रम: P, Q से आगे और Q, T से आगे → P, Q, T।',
      'R ठीक T के पीछे है → 1:P, 2:Q, 3:T, 4:R, 5:S — तीसरा स्थान T का है।',
    ],
  },
];

const KIDS_VERBAL_BANK_HI: VerbalSeed[] = [
  {
    level: 1,
    ruleFamily: 'जानवर और घर',
    prompt: 'जैसे चिड़िया घोंसले में रहती है, वैसे ही मधुमक्खी कहाँ रहती है?',
    options: ['छत्ते में', 'तालाब में', 'गुफ़ा में', 'जमीन के नीचे', 'सड़क पर', 'बादल में'],
    correctIndex: 0,
    summary: 'शाबाश! चिड़िया घोंसले में रहती है और मधुमक्खी छत्ते में रहती है।',
    steps: [
      'रिश्ता देखें: जीव → उसका घर।',
      'चिड़िया का घर घोंसला है, मधुमक्खी का घर छत्ता है!',
    ],
  },
  {
    level: 1,
    ruleFamily: 'अलग चीज़ पहचानो',
    prompt: 'इनमें से कौन-सी चीज़ बाकी सबसे अलग है?',
    options: ['आम', 'केला', 'सेब', 'संतरा', 'पेंसिल', 'अमरूद'],
    correctIndex: 4,
    summary: 'बहुत बढ़िया! पेंसिल लिखने की चीज़ है, जबकि बाकी पाँचों फल हैं।',
    steps: [
      'आम, केला, सेब, संतरा और अमरूद — ये सभी खाने के फल हैं।',
      'पेंसिल फल नहीं है, इसलिए यही अलग है!',
    ],
  },
  {
    level: 2,
    ruleFamily: 'सही जोड़ी बनाओ',
    prompt: 'जैसे दिन में सूरज दिखता है, वैसे ही रात में आकाश में क्या दिखता है?',
    options: ['चाँद', 'बरसात', 'इंद्रधनुष', 'धूप', 'बाज़ार', 'स्कूल'],
    correctIndex: 0,
    summary: 'बिल्कुल सही! दिन में सूरज चमकता है और रात में चाँद चमकता है।',
    steps: [
      'समय → आकाश में क्या दिखता है।',
      'दिन → सूरज, रात → चाँद!',
    ],
  },
  {
    level: 2,
    ruleFamily: 'कौन किससे बड़ा है',
    prompt: 'राजू की पतंग, सीमा की पतंग से ऊँची उड़ रही है। सीमा की पतंग, टीना से ऊँची है। सबसे ऊँची पतंग किसकी है?',
    options: ['राजू की', 'सीमा की', 'टीना की', 'सबकी बराबर', 'किसी की नहीं', 'पता नहीं'],
    correctIndex: 0,
    summary: 'शानदार! क्रम है राजू > सीमा > टीना — सबसे ऊँची पतंग राजू की है।',
    steps: [
      'राजू की पतंग सीमा से ऊँची है।',
      'सीमा की पतंग टीना से ऊँची है।',
      'इसलिए सबसे ऊपर राजू की पतंग है!',
    ],
  },
  {
    level: 3,
    ruleFamily: 'उल्टा शब्द',
    prompt: 'जैसे "गर्म" का उल्टा "ठंडा" है, वैसे ही "तेज़" का उल्टा क्या होगा?',
    options: ['धीमा', 'ऊँचा', 'बड़ा', 'लंबा', 'नया', 'मीठा'],
    correctIndex: 0,
    summary: 'बिल्कुल सही! गर्म का उल्टा ठंडा होता है और तेज़ का उल्टा धीमा होता है।',
    steps: [
      'गर्म ↔ ठंडा (उल्टे शब्द)।',
      'तेज़ ↔ धीमा!',
    ],
  },
  {
    level: 4,
    ruleFamily: 'अंतरिक्ष और समुद्र',
    prompt: 'इनमें से कौन-सा बाकी समूह में नहीं आता?',
    options: ['सूरज', 'चाँद', 'तारा', 'ग्रह', 'पनडुब्बी (Submarine)', 'धूमकेतु'],
    correctIndex: 4,
    summary: 'तेज़ नज़र! पनडुब्बी पानी के अंदर चलती है, जबकि बाकी पाँच आसमान/अंतरिक्ष में होते हैं।',
    steps: [
      'सूरज, चाँद, तारा, ग्रह और धूमकेतु अंतरिक्ष में होते हैं।',
      'पनडुब्बी समुद्र के अंदर चलती है, इसलिए वह अलग है!',
    ],
  },
  {
    level: 5,
    ruleFamily: 'बस्ता पहेली',
    prompt: 'चार बस्ते कतार में रखे हैं: लाल पहला है, नीला आखिरी (चौथा) है, और हरा ठीक लाल के बगल में है। पीला बस्ता किस नंबर पर है?',
    options: ['पहला (1st)', 'दूसरा (2nd)', 'तीसरा (3rd)', 'चौथा (4th)', 'कतार में नहीं', 'लाल के पास'],
    correctIndex: 2,
    summary: 'कमाल कर दिया! सही कतार है: 1:लाल, 2:हरा, 3:पीला, 4:नीला — पीला तीसरे स्थान पर है।',
    steps: [
      'स्थान 1 पर लाल और स्थान 4 पर नीला रखो।',
      'हरा लाल के बगल में है, यानी स्थान 2 पर हरा।',
      'अब सिर्फ स्थान 3 खाली बचा — वहाँ पीला बस्ता है!',
    ],
  },
];

export function generateVerbalQuestion(
  level: number,
  usedPrompts: Set<string>,
  isKidsMode = false,
  locale: LocaleCode = 'en'
): IqQuestion {
  const l = Math.max(1, Math.min(10, Math.round(level)));
  const bank =
    locale === 'hi'
      ? isKidsMode
        ? KIDS_VERBAL_BANK_HI
        : VERBAL_BANK_HI
      : isKidsMode
        ? KIDS_VERBAL_BANK
        : VERBAL_BANK;
  const unused = bank.filter((item) => !usedPrompts.has(item.prompt));
  const pool = unused.length > 0 ? unused : bank;

  // Prefer items close to target level
  const sorted = [...pool].sort(
    (a, b) => Math.abs(a.level - l) - Math.abs(b.level - l) + (Math.random() - 0.5) * 1.6
  );
  const chosen = sorted[0]!;
  usedPrompts.add(chosen.prompt);

  const indexed = chosen.options.map((text, idx) => ({
    text,
    isCorrect: idx === chosen.correctIndex,
  }));
  const shuffled = shuffle(indexed);
  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];

  return {
    id: `vrb_${Math.random().toString(36).slice(2, 9)}`,
    pillar: 'verbal',
    level: l,
    prompt: chosen.prompt,
    options: shuffled.map((o, i) => ({ id: labels[i]!, label: o.text })),
    correctIndex: shuffled.findIndex((o) => o.isCorrect),
    explanation: {
      ruleFamily: chosen.ruleFamily,
      summary: chosen.summary,
      steps: chosen.steps,
    },
  };
}
