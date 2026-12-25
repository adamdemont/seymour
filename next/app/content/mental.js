// Lists that ship with Seymour for the Mental tools: calm exercises, thinking habits and the self-checks. Their columns are described in schema/f-health.schema ("content" entries).
// CheckedDate is the day the wording was last read against SourceURL. null means nobody has compared it yet, and the page says so.

export const CalmTools = [
  { GuideKey: "box-breathing", Name: "Breathe in fours", ToolType: "Breathing", Minutes: 3, StepsText: "Breathe in through your nose for 4.\nHold for 4. Skip this if holding feels bad.\nBreathe out slowly for 4.\nRest for 4.\nGo around four times.", GentleStepsText: "Breathe in through your nose for 4.\nBreathe out slowly for 6, like cooling soup.\nGo around ten times. No holding.", WhoSkipsText: "Skip the holds if you are pregnant, or have lung or heart trouble.", PaceJSON: "{\"in\":4,\"hold\":4,\"out\":4,\"rest\":4}", SourceURL: "https://medlineplus.gov/ency/patientinstructions/000874.htm", CheckedDate: null },
  { GuideKey: "five-senses", Name: "Five senses", ToolType: "Grounding", Minutes: 3, StepsText: "Name 5 things you can see. Say them out loud if you can.\nTouch 4 things. Notice which is coldest.\nListen for 3 sounds, near and far.\nFind 2 things you can smell.\nNotice 1 thing you can taste.\nFeel your feet on the floor. You are here.", GentleStepsText: null, WhoSkipsText: null, PaceJSON: null, SourceURL: null, CheckedDate: null },
  { GuideKey: "muscle-release", Name: "Muscle release", ToolType: "Muscle release", Minutes: 8, StepsText: "Make fists for 5 seconds. Let go for 10.\nLift your shoulders to your ears for 5. Drop them for 10.\nSqueeze your eyes and jaw gently for 5. Soften for 10.\nTighten your stomach for 5. Let go for 10.\nPoint your toes for 5. Let go for 10.\nSkip any part that hurts.", GentleStepsText: null, WhoSkipsText: "Skip any part that hurts or was operated on.", PaceJSON: null, SourceURL: "https://medlineplus.gov/ency/patientinstructions/000874.htm", CheckedDate: null },
  { GuideKey: "two-minute-pause", Name: "Two-minute pause", ToolType: "Calming", Minutes: 2, StepsText: "Put the phone face up on the table. Set your feet flat.\nRest your hands. Look at one spot.\nCount ten slow breaths out. Lost count? Start at one.\nAsk: what is the next small thing?", GentleStepsText: null, WhoSkipsText: null, PaceJSON: null, SourceURL: null, CheckedDate: null },
];

export const ThinkingHabits = [
  { ThinkingHabit: "All or nothing", PlainText: "Seeing only perfect or ruined, with nothing between.", ExampleText: "One slip means it is ruined.", AskYourselfText: "What would the middle look like?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Worst case", PlainText: "Jumping to the worst thing that could happen.", ExampleText: "A late reply means a crash.", AskYourselfText: "What is most likely to happen?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Mind reading", PlainText: "Deciding what someone thinks without asking.", ExampleText: "They think I am boring.", AskYourselfText: "What did they really say or do?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Fortune telling", PlainText: "Treating a guess about the future as a fact.", ExampleText: "I will fail, so why go.", AskYourselfText: "How often has this guess come true before?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Should", PlainText: "A rule about how you ought to be, used to scold yourself.", ExampleText: "I should be over this.", AskYourselfText: "Would you hold a friend to this rule?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Blaming myself", PlainText: "Taking the blame for things you did not control.", ExampleText: "It rained because I planned it.", AskYourselfText: "Who or what else had a part in it?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Feelings as facts", PlainText: "Taking a strong feeling as proof.", ExampleText: "I feel stupid, so I am.", AskYourselfText: "What would you see if the feeling were quieter?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Labeling", PlainText: "One word for a whole person, usually yourself.", ExampleText: "I am a failure.", AskYourselfText: "What did you do, in plain words, without the label?", SourceURL: null, CheckedDate: null },
  { ThinkingHabit: "Only the bad", PlainText: "Keeping the bad part and dropping the rest.", ExampleText: "Nine kind notes, and I keep the tenth.", AskYourselfText: "What else happened that day?", SourceURL: null, CheckedDate: null },
];

export const Screeners = [
  { ScreenerKey: "phq-9", Name: "PHQ-9", AboutWhat: "Depression", LookbackText: "Over the last 2 weeks, how often have you been bothered by any of the following problems?", MaxScore: 27, RangesJSON: "[[0,\"None to minimal\"],[5,\"Mild\"],[10,\"Moderate\"],[15,\"Moderately severe\"],[20,\"Severe\"]]", UsePermission: "Developed by Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues. Free to use, no permission needed.", CanShipQuestions: true, SourceURL: "https://www.phqscreeners.com", CheckedDate: null, ForAgesText: "Adults", RetakeAfterDays: 14 },
  { ScreenerKey: "gad-7", Name: "GAD-7", AboutWhat: "Anxiety", LookbackText: "Over the last 2 weeks, how often have you been bothered by the following problems?", MaxScore: 21, RangesJSON: "[[0,\"Minimal\"],[5,\"Mild\"],[10,\"Moderate\"],[15,\"Severe\"]]", UsePermission: "Developed by Drs. Robert L. Spitzer, Janet B.W. Williams, Kurt Kroenke and colleagues. Free to use, no permission needed.", CanShipQuestions: true, SourceURL: "https://www.phqscreeners.com", CheckedDate: null, ForAgesText: "Adults", RetakeAfterDays: 14 },
];

const OFTEN = JSON.stringify(['Not at all', 'Several days', 'More than half the days', 'Nearly every day'].map((label, value) => ({ value, label })));
export const ScreenerQuestions = [
  { ScreenerID: "phq-9", QuestionNumber: 1, QuestionText: "Little interest or pleasure in doing things", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 2, QuestionText: "Feeling down, depressed, or hopeless", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 3, QuestionText: "Trouble falling or staying asleep, or sleeping too much", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 4, QuestionText: "Feeling tired or having little energy", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 5, QuestionText: "Poor appetite or overeating", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 6, QuestionText: "Feeling bad about yourself - or that you are a failure or have let yourself or your family down", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 7, QuestionText: "Trouble concentrating on things, such as reading the newspaper or watching television", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 8, QuestionText: "Moving or speaking so slowly that other people could have noticed? Or the opposite - being so fidgety or restless that you have been moving around a lot more than usual", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "phq-9", QuestionNumber: 9, QuestionText: "Thoughts that you would be better off dead or of hurting yourself in some way", ChoicesJSON: OFTEN, OpensHelpAt: 1 },
  { ScreenerID: "gad-7", QuestionNumber: 1, QuestionText: "Feeling nervous, anxious or on edge", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 2, QuestionText: "Not being able to stop or control worrying", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 3, QuestionText: "Worrying too much about different things", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 4, QuestionText: "Trouble relaxing", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 5, QuestionText: "Being so restless that it is hard to sit still", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 6, QuestionText: "Becoming easily annoyed or irritable", ChoicesJSON: OFTEN, OpensHelpAt: null },
  { ScreenerID: "gad-7", QuestionNumber: 7, QuestionText: "Feeling afraid as if something awful might happen", ChoicesJSON: OFTEN, OpensHelpAt: null },
];
