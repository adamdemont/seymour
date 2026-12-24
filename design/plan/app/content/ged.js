// Practice questions for the four high school equivalency tests, written for Seymour. The right answer is always first here and gets moved before it is shown.
// [question, right answer, three others, why]
const math = [
  ['A shirt costs $40 and is 25% off. What is the sale price?', '$30', '$10', '$15', '$35', '25% of 40 is 10, and 40 minus 10 is 30.'],
  ['Solve for x: 3x + 7 = 22', '5', '15', '9.7', '3', 'Take 7 from both sides to get 3x = 15, then divide by 3.'],
  ['A room is 12 feet by 15 feet. Flooring costs $3 a square foot. What does the floor cost?', '$540', '$180', '$162', '$81', '12 times 15 is 180 square feet. 180 times $3 is $540.'],
  ['You drive 150 miles in 2.5 hours. What is your average speed?', '60 miles an hour', '75 miles an hour', '55 miles an hour', '375 miles an hour', '150 divided by 2.5 is 60.'],
  ['Which is the largest?', '0.7', '2/3', '65%', '0.625', '2/3 is about 0.667, 65% is 0.65, so 0.7 is the largest.'],
  ['The scores are 70, 85, 90, 95 and 100. What is the average (mean)?', '88', '90', '85', '87', 'They add up to 440, and 440 divided by 5 is 88.'],
  ['A line goes through (0, 2) and (4, 10). What is its slope?', '2', '8', '1/2', '3', 'It goes up 8 while it goes across 4. 8 divided by 4 is 2.'],
  ['A right triangle has short sides of 6 and 8. How long is the longest side?', '10', '14', '48', '12', '6 squared plus 8 squared is 100, and the square root of 100 is 10.'],
  ['A bag holds 3 red, 5 blue and 2 green marbles. What is the chance of picking a blue one?', '1/2', '1/5', '5/8', '3/10', '5 of the 10 marbles are blue.'],
  ['Factor: x² + 5x + 6', '(x + 2)(x + 3)', '(x + 1)(x + 6)', '(x + 5)(x + 1)', '(x - 2)(x - 3)', '2 and 3 add up to 5 and multiply to 6.'],
];
const SHOP = 'Read this: "The shop had been quiet for weeks. When the bell over the door rang, Dana dropped her pen, smoothed her apron and smiled before she had even seen who it was." ';
const BUS = 'Read this: "The city should add a late bus. Four hundred people work the night shift at the hospital alone. A survey last spring found that one in three of them walks home after midnight. A late bus is simply the right thing to do." ';
const words = [
  [`${SHOP}How does Dana most likely feel?`, 'Eager for a customer', 'Angry at being interrupted', 'Afraid of a stranger', 'Bored with the job', 'The shop was quiet for weeks, and she smiles before she sees who it is.'],
  [`${SHOP}What does "smoothed her apron" show?`, 'She wants to look ready', 'Her apron is new', 'She is about to close', 'She spilled something', 'It is a small act of getting ready to greet someone.'],
  [`${BUS}Which sentence is an opinion with no support of its own?`, 'A late bus is simply the right thing to do.', 'Four hundred people work the night shift at the hospital alone.', 'One in three of them walks home after midnight.', 'A survey was done last spring.', 'The others could be checked. This one says only what the writer believes.'],
  [`${BUS}Which fact would help the argument most?`, 'What a late bus would cost, and how many would ride it', 'The color of the buses', 'When the hospital was built', 'How many bus drivers like music', 'A plan is easier to accept when its cost and its use are known.'],
  ['Which sentence is correct?', "The dogs wagged their tails.", "The dogs wagged there tails.", "The dogs wagged they're tails.", "The dog's wagged their tails.", 'Their shows who owns the tails. Dogs here is only more than one, so it has no apostrophe.'],
  ['Which sentence is written correctly?', 'She likes to cook, but she hates to clean.', 'She likes to cook, she hates to clean.', 'She likes to cook but, she hates to clean.', 'She likes to cook she hates to clean.', 'Two full sentences can be joined with a comma and a word such as but.'],
  ['Pick the word that fits: "Neither of the brothers ___ home."', 'is', 'are', 'were', 'be', 'Neither means not one and not the other, so it takes is.'],
  ['Pick the best link: "The store was closed. ___, we ate at home."', 'As a result', 'For example', 'On the other hand', 'In the same way', 'Eating at home happened because the store was closed.'],
  ['"His excuses were as thin as paper." What does this mean?', 'The excuses were weak', 'The excuses were written down', 'The excuses were short', 'The excuses were true', 'Paper tears easily, and so do these excuses.'],
  ['Which sentence is best in a letter to an employer?', 'I would like to talk about the open position.', 'Hey, that job still up for grabs?', 'I guess I could work there.', 'You need to call me about the job.', 'It is polite, clear and says what you want.'],
];
const civics = [
  ['Which part of the United States government makes laws?', 'Congress', 'The President', 'The Supreme Court', 'The Cabinet', 'Congress writes and passes laws. The President signs or vetoes them, and the courts say what they mean.'],
  ['What are the first ten amendments to the Constitution called?', 'The Bill of Rights', 'The Declaration of Independence', 'The Articles of Confederation', 'The Federalist Papers', 'They were added in 1791 to protect people from the government.'],
  ['The President vetoes a bill. How can it still become law?', 'Two thirds of both the House and the Senate vote for it', 'The Supreme Court approves it', 'A majority of governors sign it', 'It cannot', 'This is called overriding a veto.'],
  ['What did the 19th Amendment do?', 'Said the right to vote cannot be denied because of sex', 'Ended slavery', 'Set the voting age at 18', 'Created the income tax', 'It was added in 1920.'],
  ['What did the 13th Amendment do?', 'Ended slavery, except as punishment for a crime', 'Gave women the vote', 'Limited a President to two terms', 'Protected free speech', 'It was added in 1865, after the Civil War.'],
  ['The price of eggs goes up because fewer are laid. What happened?', 'Supply went down', 'Supply went up', 'Demand went down', 'The price was set by law', 'When there is less of something and people still want it, its price tends to go up.'],
  ['What is inflation?', 'A general rise in prices over time', 'A rise in the number of jobs', 'A tax on goods from other countries', 'A fall in what a business owes', 'With inflation, the same dollar buys less.'],
  ['What is a tariff?', 'A tax on goods from another country', 'A limit on wages', 'A loan from the government', 'A vote by the people', 'It raises the price of goods brought into the country.'],
  ['Why does the Constitution split power among three branches?', 'So no one branch has too much', 'So laws pass faster', 'So each state has its own branch', 'So elections are held every year', 'Each branch can check the others. This is called checks and balances.'],
  ['A map says 1 inch is 50 miles. Two towns are 3.5 inches apart. How far is that?', '175 miles', '150 miles', '53.5 miles', '350 miles', '3.5 times 50 is 175.'],
];
const science = [
  ['Plants use sunlight, water and carbon dioxide to make food. What gas do they give off?', 'Oxygen', 'Nitrogen', 'Hydrogen', 'Helium', 'This is photosynthesis. The oxygen comes from the water.'],
  ['A student gives one plant fertilizer and an identical plant none. What is the plant with none called?', 'The control', 'The result', 'The hypothesis', 'The variable', 'The control shows what happens without the thing being tested.'],
  ['What part of an atom has a negative charge?', 'The electron', 'The proton', 'The neutron', 'The nucleus', 'Protons are positive and neutrons have no charge.'],
  ['A 10 kilogram box is pushed with a force of 20 newtons and nothing rubs against it. How fast does it speed up?', '2 meters per second, each second', '200 meters per second, each second', '0.5 meters per second, each second', '30 meters per second, each second', 'Force is mass times acceleration, so 20 divided by 10 is 2.'],
  ['Which is a chemical change?', 'Iron rusting', 'Ice melting', 'Paper being torn', 'Sugar dissolving in tea', 'Rust is a new substance. The others are still the same stuff.'],
  ['What causes day and night?', 'The Earth turning on its axis', 'The Earth going around the Sun', 'The Moon blocking the Sun', 'Clouds moving', 'The Earth turns once about every 24 hours.'],
  ['Rabbits eat grass, and foxes eat rabbits. Most of the foxes leave. What is likely to happen first?', 'There are more rabbits', 'There is more grass', 'There are fewer rabbits', 'Nothing changes', 'Fewer rabbits are eaten, so their number grows. Then they eat more grass.'],
  ['Which cells carry oxygen in human blood?', 'Red blood cells', 'White blood cells', 'Platelets', 'Nerve cells', 'White cells fight infection and platelets help blood clot.'],
  ['Two parents each carry one gene for brown eyes (B, stronger) and one for blue (b). In this simple model, what share of their children would have blue eyes?', '1 in 4', '1 in 2', '3 in 4', 'None', 'Only bb gives blue, which is one of the four ways the genes can meet.'],
  ['When a ball is held high and then dropped, its stored energy turns into what?', 'Energy of motion', 'Light', 'Chemical energy', 'Nothing. It is lost', 'Stored (potential) energy becomes moving (kinetic) energy as it falls.'],
];
const make = (l) => l.map(([text, ans, b, c, d, why]) => ({ text, ans, others: [b, c, d], why }));
export const GED = { Math: make(math), 'Reading and writing': make(words), 'Social studies': make(civics), Science: make(science) };
