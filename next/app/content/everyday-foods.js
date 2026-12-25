// Three hundred everyday foods, so the food log can count what people really eat before they have saved anything.
// Numbers are for the serving shown. They come from the U.S. Department of Agriculture's own printed tables (public domain), read December 25, 2026:
//   Nutritive Value of Foods (Home and Garden Bulletin 72, 2002); Standard Reference lists for energy (release 20), carbohydrate (16), protein (13) and sodium (15);
//   and the USDA paper on sugar and fiber in 70 foods (2002). Those tables fed FoodData Central, which is newer: this list was not checked against its site.
// A number with ? was not found in those tables. It is a usual figure, and the app says "not checked yet" beside it.
// name | other words people type, ; between, * in front when the word could mean several foods | serving | grams | calories | carbs g | sugar g | fiber g | protein g | sodium mg
export const FOOD_SOURCES = { name: 'USDA food tables', url: 'https://www.nal.usda.gov/human-nutrition-and-food-safety/food-composition', printed: 'https://www.canr.msu.edu/uploads/236/66640/hg72_2002.pdf', CheckedDate: '2026-12-25' };
const TEXT = `
# Grains
White rice, cooked|*rice;white rice;steamed rice;jasmine rice;basmati rice|1 cup|158|205|44.5|0|0.5|4.3|2
Brown rice, cooked|brown rice|1 cup|195|216|44.8|0.9|6.5|5?|10
Fried rice|fried rice;egg fried rice|1 cup|137|238?|45?|0.5?|1.5?|5.5?|530?
Couscous, cooked|couscous|1 cup|157|176|36.5|0.2?|2.2?|6?|8
Quinoa, cooked|quinoa|1 cup|185|222?|39.4?|1.6?|5.2?|8.1?|13?
Spaghetti, cooked, plain|*pasta;*spaghetti;*noodles;plain pasta;penne;linguine;fettuccine;angel hair|1 cup|140|221|39.7|0.7|2.9|6.7|1
Whole wheat spaghetti, cooked|whole wheat pasta;whole grain pasta;whole wheat spaghetti|1 cup|140|174|37.2|1.1?|6.3?|7.5?|4?
Macaroni, cooked, plain|macaroni;elbow noodles|1 cup|140|221|39.7|0.8?|2.5?|6.7|1
Egg noodles, cooked|egg noodles|1 cup|160|221|39.7|0.6?|1.9?|7.6|11?
Grits, cooked|grits|1 cup|242|145|31|0.7|3|3|0
Cream of wheat, cooked|cream of wheat;farina|1 cup|239|129|27|0.2?|1.2|4|139
Oatmeal, cooked in water|oatmeal;oats;porridge|1 cup|234|145|25|0.3|4|6|2
Instant oatmeal, maple and brown sugar|instant oatmeal;flavored oatmeal;maple oatmeal|1 packet|155|153|31|12?|2.6|4|234
Instant oatmeal, plain|plain instant oatmeal|1 packet|177|104|18|1.4|3|4|285
Bulgur, cooked|bulgur|1 cup|182|151|34|0.2?|8.2|6|9
# Bread
White bread|*bread;*toast;white bread;white toast;slice of bread;sandwich bread|1 slice|25|67|12|1.4|0.6|2|135
Wheat bread|wheat bread;wheat toast|1 slice|25|65|12|0.4|1.1|2|133
Whole wheat bread|whole wheat bread;whole wheat toast;whole grain bread|1 slice|28|69|13|1.4|1.9|3|148
Rye bread|rye bread;rye toast;rye|1 slice|32|83|15|0.7|1.9|3|211
Raisin bread|raisin bread;raisin toast;cinnamon raisin bread|1 slice|26|71|14|1.5?|1.1|2|101
French or sourdough bread|french bread;sourdough;sourdough bread;sourdough toast;italian bread;baguette|1 slice|25|72|13|0.6?|0.8?|2.2|152
Banana bread|banana bread|1 slice|60|196?|32.8?|18?|0.7?|2.6?|181?
Garlic bread|garlic bread;garlic toast|1 slice|43|150?|18?|1.6?|1.1?|3.6?|230?
Bagel, plain|bagel;bagels;plain bagel|1 bagel|71|195|38|3.7|1.6|7|379
English muffin|english muffin|1 muffin|57|129|26.2|2?|1.5?|4.8|264
Croissant|croissant|1 croissant|57|231|26.1|6.4?|1.5?|4.7|424
Biscuit|biscuit;buttermilk biscuit|1 biscuit|60|212|27|1.3?|0.9|4|348
Dinner roll|dinner roll;roll;bread roll|1 roll|28|87|14.1|1.6?|0.8?|2.4?|146
Hamburger or hot dog bun|hamburger bun;hot dog bun;burger bun;bun|1 bun|43|120|21.3|1.3|0.9|3.7|241
Pita bread|pita;pita bread|1 pita|60|165|33.4|0.8?|1.3?|5.5|322
Naan|naan;naan bread|1 piece|90|262?|45.4?|3.2?|2?|8.7?|418?
Corn tortilla|corn tortilla|1 tortilla|26|57|12.1|0.5|1.4|1.5|42
Flour tortilla|*tortilla;flour tortilla;*wrap|1 tortilla|32|100|17.8|0.2|0.8|2.8|153
Cornbread|cornbread;corn bread;*corn muffin|1 piece|60|188|28.9|8?|1.4?|4.3?|467
Stuffing|stuffing;bread stuffing|1/2 cup|100|178|22|2?|2.9|3|543
# Breakfast
Toasted oat rings cereal|*cereal;*bowl of cereal;cheerios;oat cereal|1 cup|30|110|23|1.2?|2.6|3|284
Honey nut oat cereal|honey nut cheerios|1 cup|30|115|24|10?|1.6|3|259
Corn flakes|corn flakes;cornflakes|1 cup|28|102|24|2.7?|0.8|2|298
Frosted corn flakes|frosted flakes|3/4 cup|31|119|28|12?|0.6|1|200
Crisped rice cereal|rice krispies|1 1/4 cup|33|124|29|3?|0.4|2|354
Raisin bran|raisin bran|1 cup|61|186|47|18?|8.2|6|354
Bran flakes|bran flakes|3/4 cup|29|95|23|5?|4.6|3|226
Shredded wheat|shredded wheat|2 biscuits|46|156|38|0.4?|5.3|5|3
Frosted shredded wheat|frosted mini wheats;mini wheats|1 cup|51|173|42|11?|5.5|5|2
Cinnamon toast cereal|cinnamon toast crunch|3/4 cup|30|124|24|10?|1.5|2|210
Fruit loops cereal|froot loops;fruit loops|1 cup|30|117|26|13?|0.6|1|141
Marshmallow oat cereal|lucky charms|1 cup|30|116|25|11?|1.2|2|203
Granola|granola|3/4 cup|55|248|36|14?|3.5|6|89
Pancake, plain|pancake;pancakes;flapjack;hotcake|1 pancake|38|74|13.9?|2.5?|0.5?|2|239
Waffle, frozen, toasted|waffle;waffles;frozen waffle|1 waffle|33|103|13.4|1.2?|0.7|2.1|169
French toast|french toast|1 slice|65|149?|16.3?|4?|0.7?|5?|311?
Toaster pastry|pop tart;pop tarts;toaster pastry|1 pastry|50|206|34.1|15?|0.5?|2.4|210
Breakfast bar, fruit filled|breakfast bar;cereal bar;fruit bar|1 bar|37|121|28|14?|0.8|2|203
Bacon, egg and cheese biscuit|bacon egg and cheese biscuit;bacon egg cheese biscuit;bacon egg and cheese|1 sandwich|144|436?|33?|3?|1?|17?|1230?
Sausage and egg biscuit|sausage egg biscuit;sausage biscuit with egg;sausage and egg biscuit|1 sandwich|162|505?|33?|3?|1?|18?|1210?
Breakfast burrito|breakfast burrito|1 burrito|110|300?|26?|2?|1.5?|12?|790?
# Eggs and dairy
Egg, large|egg;eggs;boiled egg;hard boiled egg;poached egg|1 egg|50|78|0.6?|0.6?|0|6.3|62?
Egg, fried|fried egg;fried eggs;sunny side up egg|1 egg|46|92|1|0.2?|0|6|162
Egg, scrambled|scrambled egg;scrambled eggs;omelet;omelette|1 egg|61|101|1|0.8?|0|7|171
Milk, whole|whole milk;vitamin d milk|1 cup|244|150|11|12?|0|8|120
Milk, 2%|*milk;2% milk;two percent milk;reduced fat milk|1 cup|244|121|12|12?|0|8|122
Milk, 1%|1% milk;one percent milk;low fat milk;lowfat milk|1 cup|244|102|12|12.5?|0|8|123
Milk, skim|skim milk;fat free milk;nonfat milk|1 cup|245|86|12|12?|0|8|126
Chocolate milk|chocolate milk|1 cup|250|208|26|23.9|2|8|149
Buttermilk|buttermilk|1 cup|245|99|12|12?|0|8|257
Soy milk|soy milk;soymilk|1 cup|245|132|11.4|1?|1.5?|8?|29
Almond milk, unsweetened|unsweetened almond milk|1 cup|240|37?|1.4?|0?|0.5?|1.4?|173?
Almond milk, sweetened vanilla|*almond milk;vanilla almond milk|1 cup|240|91|16?|15?|1?|1?|150?
Oat milk|oat milk;oatmilk|1 cup|240|120?|16?|7?|2?|3?|100?
Yogurt, plain, low-fat|plain yogurt;low fat yogurt;natural yogurt|8 oz|227|144|16|16|0|12|159
Yogurt with fruit, low-fat|*yogurt;*yoghurt;fruit yogurt;strawberry yogurt;flavored yogurt;vanilla yogurt|8 oz|227|231|43|42.3|0|10|133
Greek yogurt, plain, nonfat|greek yogurt;plain greek yogurt|6 oz|170|100?|6.1?|5.5?|0?|17?|61?
Cottage cheese|cottage cheese|1/2 cup|105|109|3|2.8?|0|13|425
Cheddar cheese|*cheese;cheddar;cheddar cheese;slice of cheese|1 oz|28|114|0|0.1?|0|7|176
American cheese|american cheese;cheese slice|1 oz|28|106|0|0.6?|0|6|406
Mozzarella|mozzarella;mozzarella cheese;string cheese;cheese stick|1 oz|28|80|1|0.3?|0|6|106
Swiss cheese|swiss cheese;swiss|1 oz|28|107|1|0.4?|0|8|74
Feta cheese|feta;feta cheese|1 oz|28|75|1|1.2?|0|4|316
Parmesan, grated|parmesan;parmesan cheese|1 tbsp|5|23|0.2|0?|0|2.1|94
Cream cheese|cream cheese|1 tbsp|14.5|51|0.4|0.4?|0?|1.1?|43
Sour cream|sour cream|2 tbsp|29|62|1.3|1?|0|0.9|15
Half and half|half and half;coffee creamer;creamer|2 tbsp|30|39|1.3|1.2?|0|0.9|12
Whipped cream|whipped cream;whipped topping|1/4 cup|15|39|1.8|1.2?|0|0.5|20
Butter|butter;pat of butter|1 tbsp|14|102|0|0?|0|0|117
Margarine|margarine|1 tbsp|14|101|0|0?|0|0|132
# Meat and fish
Chicken breast, roasted, no skin|chicken breast;*chicken;grilled chicken;grilled chicken breast;baked chicken;baked chicken breast;roast chicken;rotisserie chicken|3 oz|86|142|0|0?|0?|26.7|64
Chicken breast, fried, with skin|fried chicken;fried chicken breast|1 piece|98|218|1.6|0?|0.1?|31?|74
Chicken thigh, roasted, no skin|chicken thigh;chicken thighs|1 thigh|52|109|0|0?|0?|13.5|46
Chicken drumstick, roasted, no skin|drumstick;drumsticks;chicken leg;chicken drumstick|1 drumstick|44|76|0|0?|0?|12.4|42
Chicken wing, fried in batter|chicken wing;chicken wings;wings;hot wings;buffalo wings|1 wing|49|159|5.4?|0?|0.1?|9.7?|157
Chicken nuggets|chicken nugget;chicken nuggets;nuggets;mcnuggets;chicken strips;chicken tenders|6 pieces|106|315|15.3|0?|0?|18|513
Turkey, roasted|turkey;roast turkey;turkey breast|3 oz|85|145|0|0?|0?|25.4|60
Turkey lunch meat|deli turkey;turkey lunch meat;sliced turkey;turkey cold cuts|2 oz|57|60?|2.4?|2?|0.3?|9.7?|580?
Ground turkey, cooked|turkey burger;ground turkey|1 patty|82|193|0|0?|0?|22.4|88
Ground beef patty, cooked, no bun|ground beef;hamburger meat;hamburger patty;beef patty;burger patty|3 oz|85|230|0|0?|0?|23.1|64
Pot roast|pot roast;roast beef;beef roast;*brisket|3 oz|85|213|0|0?|0?|26.4|60
Steak, sirloin|steak;sirloin;beef steak;*ribeye|3 oz|85|151|0|0?|0?|25.8|56
Pork chop|pork chop;pork chops|3 oz|85|153|0|0?|0?|25.7|73
Pork roast|pork roast;pork loin;roast pork|3 oz|85|190|0|0?|0?|24.4|40
Pulled pork with barbecue sauce|pulled pork;bbq pork;barbecue pork|3 oz|85|150?|16?|13?|1?|11?|570?
Spareribs|ribs;spareribs;spare ribs;pork ribs;bbq ribs|3 oz|85|337|0|0?|0?|24.7|79
Ham, sliced|ham;sliced ham;deli ham|2 slices|57|92?|2.2|0?|0.7?|9.4?|810
Bacon|bacon;strip of bacon;strips of bacon;bacon strips|3 slices|19|103|0.3|0?|0|5.8|303
Sausage links|*sausage;sausage link;sausage links;breakfast sausage;pork sausage|2 links|26|88|0|0?|0?|5.1|336
Italian sausage|italian sausage;bratwurst;brat|1 link|84|286?|3.5?|0.8?|0.1?|16?|1010?
Hot dog, no bun|frankfurter;hot dog without bun;hot dog no bun;wiener|1 hot dog|45|137|1.8?|1?|0?|5.4|513
Bologna|bologna;baloney|2 slices|57|175|3.1|1?|0?|6.9|578
Salami|salami|2 slices|57|191|1.3|0.5?|0?|7.9|604
Pepperoni|pepperoni|15 slices|28|138?|0.3?|0?|0?|5.5?|440?
Lamb, roasted|lamb;leg of lamb|3 oz|85|162|0|0?|0?|24.1|58
Beef liver, fried|liver;beef liver;liver and onions|3 oz|85|149|4.4?|0?|0?|22.7|90
Meatloaf|meatloaf;meat loaf|3 oz|85|170?|6?|1.5?|0.4?|14?|330?
Meatballs|meatball;meatballs|3 meatballs|85|240?|7?|3?|2?|12?|560?
Salmon, baked|salmon;baked salmon;grilled salmon|3 oz|85|184|0|0?|0|23|56
Tuna, canned in water|tuna;canned tuna;can of tuna|3 oz|85|109|0|0?|0?|20?|320
Tuna salad|tuna salad;tuna fish salad|1/2 cup|103|192?|9.6?|5?|0?|16.4?|412?
Chicken salad|chicken salad|1/2 cup|104|250?|4?|2?|0.4?|14?|380?
Egg salad|egg salad|1/2 cup|111|350?|2?|1.5?|0?|11?|400?
Cod, baked|cod;baked fish;*fish;*white fish;*tilapia|3 oz|85|89|0|0?|0|20|77
Catfish, breaded, fried|catfish;fried fish;fried catfish|3 oz|85|195|7|0?|0.6|15|238
Fish sticks|fish stick;fish sticks|3 sticks|84|228|21|2?|0|12|489
Shrimp, breaded, fried|fried shrimp;breaded shrimp;popcorn shrimp|3 oz|85|206|9.8|0.7?|0.3?|18?|292
Shrimp|shrimp;boiled shrimp;shrimp cocktail|3 oz|85|102|1|0?|0|20|144
Crab|crab;crab meat;crab legs|3 oz|85|87|0|0?|0|17|237
Sardines, canned in oil|sardines|3 oz|85|177|0|0?|0|21|429
# Beans, nuts and tofu
Black beans, cooked|black beans|1/2 cup|86|114|20.4|0.3?|7.5|7.6|1
Kidney beans, cooked|kidney beans;red beans|1/2 cup|89|113|20.2|0.3?|5.7|7.7|2
Pinto beans, cooked|*beans;pinto beans|1/2 cup|86|123|21.2|0.3?|7.7|7|2
Refried beans|refried beans|1/2 cup|126|119|19.6|0.5?|5.9|6.9|377
Baked beans|baked beans;pork and beans|1/2 cup|127|120|26.1|10?|7|6.1|504
Chickpeas|chickpeas;garbanzo beans;garbanzos|1/2 cup|82|135|22.5|3.9?|6.2|7.3|6
Lentils, cooked|lentils;dal;daal|1/2 cup|99|115|19.9|0.4|7.8|8.9|2
Lima beans, cooked|lima beans;butter beans|1/2 cup|94|108|19.6|2.7?|6.6?|7.3|2?
Hummus|hummus|2 tbsp|28|46|4|0.1?|1.5|2.2?|106
Tofu, firm|tofu|3 oz|81|57|2.4|0.5?|0.7?|6.6?|6
Edamame|edamame;soybeans|1/2 cup|78|94?|7?|1.7?|4?|9?|5?
Peanut butter|peanut butter;pb;*almond butter|2 tbsp|32|188|5.9|3?|1.6|8.1|156
Peanuts, dry roasted, salted|peanuts|1 oz|28|166|6.1|1.4?|2.4|7.5|230
Almonds|almonds|1 oz|28|163|5.6|1.2?|3.5|6|0
Walnuts|walnuts|1 oz|28|185|3.9|0.7?|1.9|4.3|1?
Cashews, salted|cashews|1 oz|28|163|9.3|1.4?|0.9?|4.3|181
Pecans|pecans|1 oz|28|196|3.9|1.1?|2.7?|2.6|0?
Pistachios|pistachios|1 oz|28|161|7.6|2.2?|2.9?|5.8|121?
Mixed nuts, salted|*nuts;mixed nuts;handful of nuts|1 oz|28|168|7.2|1.3?|2.6?|4.9|190
Sunflower seeds, salted|sunflower seeds|1 oz|28|165|6.8|0.8?|3.1?|5.5?|221
# Fruit
Apple|apple;apples|1 apple|138|81|21|13.9|3.7|0|0
Applesauce, unsweetened|applesauce;unsweetened applesauce;apple sauce|1/2 cup|122|53|14|11.5?|1.5|0|3
Applesauce, sweetened|sweetened applesauce|1/2 cup|128|97|25.5|21?|1.6|0|4
Apricot|apricot;apricots|1 apricot|35|17|4|3.2?|0.8|0|0
Avocado|avocado;avacado;avocado slices|1/2 avocado|85|150|6|0.1|4.2|3|9
Guacamole|guacamole;guac|1/4 cup|58|90?|5?|0.4?|3.7?|1.2?|200?
Banana|banana;bananas|1 banana|118|109|28|13.4|2.8|1|1
Blackberries|blackberries|1 cup|144|75|18|7?|7.6|1|0
Blueberries|blueberries|1 cup|145|81|20|14.4?|3.9|1|9
Raspberries|raspberries|1 cup|123|60|14|5.4?|8.4|1|0
Strawberries|strawberries;*berries|1 cup|166|50|12|8.1?|3.8|1|2
Cantaloupe|cantaloupe;*melon|1 cup|160|56|13|12.6?|1.3|1|14
Honeydew|honeydew;honeydew melon|1 cup|170|60|16|13.8?|1|1|17
Watermelon|watermelon;slice of watermelon|1 cup|152|49|11|9.6|0.8|1|3
Cherries|cherries|10 cherries|68|49|11|8.7?|1.6|1|0
Dates|dates;medjool dates|5 dates|42|116|31|27?|3.2|1|1
Fruit cocktail, in syrup|fruit cocktail;canned fruit|1/2 cup|124|91|23.5|22?|1.3|0.5|8
Fruit salad|fruit salad;*fruit;mixed fruit;fruit cup|1 cup|175|97?|24?|18?|2.5?|1.4?|2?
Grapefruit|grapefruit|1/2 grapefruit|123|37|9|7|1.4|1|0
Grapes|grapes|1 cup|160|114|28|20.8|1.6|1|3
Kiwi|kiwi;kiwi fruit;kiwifruit|1 kiwi|76|46|11|6.8?|2.6|1|4
Mango|mango|1 mango|207|135|35|26.4|3.7|1|4
Nectarine|nectarine|1 nectarine|136|67|16|11.2|2.2|1|0
Orange|orange;oranges;navel orange|1 orange|131|62|15|11|3.1|1|0
Tangerine|tangerine;clementine;mandarin;cutie|1 tangerine|84|37|9|8.9?|1.9|1|1
Papaya|papaya|1 cup|140|55|14|11?|2.5|1|4
Peach|peach;peaches|1 peach|98|42|11|8.6|2|1|0
Peaches, canned in heavy syrup|canned peaches|1/2 cup|131|97|26|24?|1.7|0.5|8
Pear|pear;pears|1 pear|166|98|25|17.8|4|1|0
Pineapple|pineapple|1 cup|155|76|19|14.3|1.9|1|2
Plum|plum;plums|1 plum|66|36|9|5.7|1|1|0
Prunes|prunes|5 prunes|42|100|26|15.9|3|1|2
Raisins|raisins;box of raisins|1/4 cup|36|109|28.8|21.3|1.5|1.3|4
Dried cranberries|dried cranberries;craisins|1/4 cup|40|123?|33?|29?|2?|0?|2?
Cranberry sauce|cranberry sauce|1 slice|57|86|22|21?|0.6|0|17
# Vegetables
Baked potato, with skin|baked potato;*potato;jacket potato;*potatoes|1 potato|202|188|42.7|1|4.7|4|20
Boiled potato, no skin|boiled potato;boiled potatoes|1 potato|136|118|27.4?|0.7|2.8|2.5?|5?
Mashed potatoes|mashed potato;mashed potatoes|1/2 cup|105|119|17.6?|1.5?|1.6?|2|333?
Hash browns|hash browns;hashbrowns;hash brown;home fries|1/2 cup|78|207|27.4|1.2?|2.5?|1.9|267?
French fries, medium order|fries;french fries;medium fries|1 order|134|427|53.4|0.6|5.5|5.8|266
Tater tots|tater tots;tots|10 pieces|86|165?|24?|0.5?|2.2?|1.7?|360?
Sweet potato, baked|sweet potato;yam;baked sweet potato|1 potato|146|131|30.2|9.5?|4.8|2.5|15
Sweet potato fries|sweet potato fries|3 oz|85|140?|24?|8?|3?|1.5?|170?
Corn|corn;corn on the cob;ear of corn;sweet corn|1 ear|77|83|19.3|2.3|3.3|2.6|13
Canned corn|canned corn|1/2 cup|105|83|20.4|5?|2.1?|2.5?|286
Green peas|peas;green peas;sweet peas|1/2 cup|80|63|11.4|4.9|2.8|4.1|70
Green beans|green beans;string beans;snap beans|1/2 cup|63|22|4.9|1.5|2|1.2|2
Broccoli, cooked|broccoli;steamed broccoli|1/2 cup|78|28|5.6|1.5|2.6|2.3|21
Broccoli, raw|raw broccoli|1 cup|88|30|5.8?|0.6|3.1|2.5?|24
Cauliflower, cooked|cauliflower|1/2 cup|62|15|2.6?|1.3?|1.4?|1.1|10
Cauliflower rice|cauliflower rice;riced cauliflower|1 cup|107|27?|5?|2?|2?|2?|32?
Carrots, raw|carrot;carrots;baby carrots;carrot sticks|1/2 cup|55|23|5.3|2.7|1.6|0.6?|20
Carrots, cooked|cooked carrots|1/2 cup|78|28|6.4|5.7|3|0.9|52
Celery|celery;celery sticks|1 cup|120|19|3.6|1.6?|1.9?|0.8?|104
Cucumber|cucumber;cucumber slices|1 cup|104|16|3.8|1.5|1.2|0.7?|2?
Lettuce, iceberg|lettuce;iceberg lettuce|1 cup|55|8|1.2|0.9|0.5|0.5?|5?
Romaine lettuce|romaine;romaine lettuce|1 cup|56|10|1.8|0.7?|1.2?|0.7?|4?
Side salad, no dressing|*salad;side salad;green salad;garden salad;tossed salad|1 1/2 cups|207|33?|6.7?|3?|2?|2.6?|54?
Caesar salad, with dressing|caesar salad|1 bowl|200|360?|14?|4?|4?|9?|800?
Spinach, raw|spinach;raw spinach;baby spinach|1 cup|30|7|1.1|0.2|1|0.9?|24
Spinach, cooked|cooked spinach|1/2 cup|90|21|3.4|0.4?|2.2|2.7|63
Kale, cooked|kale;cooked kale|1/2 cup|65|18|3.7|0.8?|1.3?|1.2|15?
Collard greens, cooked|collards;collard greens;greens|1/2 cup|95|25|4.7|0.4?|2.7?|2|9?
Cabbage, cooked|cabbage;cooked cabbage|1/2 cup|75|18|3.3?|2.1?|1.4?|0.8|6
Coleslaw|coleslaw;cole slaw;slaw|3/4 cup|99|147|12.8?|10?|1.5?|1.5?|267
Onion, raw|onion;onions;raw onion|1/4 cup|40|16|4|2.1|0.8|0.4?|2?
Bell pepper|bell pepper;green pepper;peppers;red pepper|1 cup|149|30|6.9|2.9|2.3|1.4|4?
Tomato|tomato;tomatoes;cherry tomatoes;sliced tomato|1 cup|180|32|7.1|3|2.4|1.5|16
Mushrooms|mushroom;mushrooms|1 cup|70|15|2.3|1.2?|0.7?|2.2?|3?
Zucchini or yellow squash, cooked|zucchini;*squash;yellow squash;summer squash|1 cup|180|36|7.8?|4.7?|2.5?|1.6?|2?
Butternut or acorn squash, baked|butternut squash;acorn squash;winter squash|1 cup|205|76|18.1|6.8?|5.7?|1.8?|2?
Asparagus, cooked|asparagus|4 spears|60|13|2.5|0.8?|1.2?|1.6|8?
Brussels sprouts, cooked|brussels sprouts;brussel sprouts|1/2 cup|78|28|5.5|1.4?|2?|2|16?
Beets, canned|beets;beet|1/2 cup|85|27|6.1?|4.7?|1.5?|0.8?|165
Okra, cooked|okra|1/2 cup|80|18|3.6|1.9?|2?|1.5?|5?
Pickle, dill|pickle;pickles;dill pickle|1 pickle|65|8|2.7|0.7?|0.8?|0.4?|833
Sauerkraut|sauerkraut|1/2 cup|118|23|5.1|2.1?|3.4?|1.1?|780
Olives|olives;black olives;olive|5 olives|22|25|1.4|0?|0.7?|0.2?|192
Mixed vegetables, cooked|mixed vegetables;*vegetables;veggies;stir fry vegetables|1/2 cup|91|59?|11.9?|2.8?|4?|2.6?|32?
# Meals
Cheeseburger, fast food, small|cheeseburger;burger with cheese;cheese burger|1 sandwich|113|305|26.5|7?|1.4?|16|616
Hamburger, fast food, small|hamburger;*burger|1 sandwich|106|273|34.3|6?|2.3?|12.3|534
Large hamburger with toppings|large hamburger;big burger;whopper;quarter pounder|1 sandwich|218|512|40?|9?|2.5?|26?|825?
Veggie burger patty|veggie burger;garden burger;black bean burger|1 patty|70|124?|10?|0.8?|3.4?|11?|398?
Cheese pizza, fast food|*pizza;cheese pizza;pizza, cheese|1 slice|63|169|20.5|2.3?|1.4|7.7|336
Pepperoni pizza, fast food|pepperoni pizza;pizza, pepperoni;meat pizza|1 slice|71|196|19.9|2.4?|1.2?|10.1|267
Taco, fast food, small|taco;tacos;beef taco|1 taco|171|371|26.7|3?|4?|20.7|802
Bean and cheese burrito|bean burrito;bean and cheese burrito|1 burrito|93|189|27.5|1?|3.5?|7.5|583
Beef and bean burrito|*burrito;beef burrito;beef and bean burrito|1 burrito|116|255?|33|2?|3?|11.2|668
Quesadilla, cheese|quesadilla;cheese quesadilla|1 quesadilla|180|529?|44?|2?|3?|21?|1130?
Nachos with cheese|nachos;nachos with cheese;cheese nachos|7 nachos|113|346|36.3|2.6?|2.5?|9?|816
Enchilada, cheese|enchilada;enchiladas;cheese enchilada|1 enchilada|163|319?|28.5?|3?|3?|9.6?|784?
Tamale|tamale;tamales|1 tamale|142|245?|25?|1.5?|4?|9?|600?
Chicken sandwich, fried|chicken sandwich;fried chicken sandwich;chicken fillet sandwich|1 sandwich|182|515|38.7|5?|1.5?|24.1|957
Fish sandwich with cheese|fish sandwich;filet o fish;fish sandwich with cheese|1 sandwich|183|523|47.6|4?|1.5?|20.6|939
Submarine sandwich, cold cuts|sub;submarine sandwich;hoagie;sub sandwich;italian sub;cold cut sub|1 sandwich|228|456|51.1|7?|3?|21.8?|1651
Hot dog, with bun|hot dog;hot dogs;hotdog;hotdogs|1 hot dog|98|242|18|4?|1?|10.4?|670
Corn dog|corn dog;corndog;corn dogs|1 corn dog|175|460|55.8|10?|2?|16.8?|973
Grilled cheese sandwich|grilled cheese;grilled cheese sandwich;toasted cheese sandwich|1 sandwich|117|366?|28?|4?|1.5?|14?|920?
Peanut butter and jelly sandwich|peanut butter and jelly;pb&j;pbj;pb and j;peanut butter and jelly sandwich;peanut butter jelly sandwich|1 sandwich|100|350?|43?|16?|3.5?|11?|380?
Ham and cheese sandwich|ham and cheese;ham sandwich;ham and cheese sandwich|1 sandwich|146|352?|33?|4?|1.5?|21?|770?
Turkey sandwich, plain|turkey sandwich|1 sandwich|140|300?|29?|4?|2?|20?|950?
Tuna salad sandwich|tuna sandwich;tuna salad sandwich;tuna fish sandwich|1 sandwich|160|340?|34?|6?|2?|18?|640?
BLT sandwich|blt;blt sandwich;bacon lettuce and tomato;bacon lettuce tomato sandwich|1 sandwich|150|340?|30?|5?|2?|12?|760?
Sloppy joe|sloppy joe;sloppy joes|1 sandwich|180|340?|38?|11?|2?|17?|780?
Macaroni and cheese|mac and cheese;macaroni and cheese;mac n cheese;kraft dinner|1 cup|252|207|29|2?|1.3?|8?|1058
Spaghetti with meat sauce|spaghetti with meat sauce;spaghetti and meatballs;spaghetti bolognese;pasta with meat sauce;spaghetti and meat sauce|1 cup|248|280?|36?|8?|4?|15?|700?
Spaghetti with tomato sauce|spaghetti with sauce;pasta with sauce;spaghetti with tomato sauce;pasta with tomato sauce;spaghetti and sauce|1 cup|250|225?|40?|8?|4?|7.5?|500?
Lasagna with meat|lasagna;lasagne;meat lasagna|1 piece|215|290?|27?|7?|3?|18?|760?
Fettuccine alfredo|alfredo;fettuccine alfredo|1 cup|200|400?|37?|3?|2?|13?|650?
Ravioli, cheese, with sauce|ravioli|1 cup|242|240?|37?|6?|3?|9?|1000?
Chicken pot pie|chicken pot pie;pot pie|1 small pie|217|484|42.7|5?|1.7?|13?|857
Chili with beans|chili;chili con carne;chilli;bowl of chili|1 cup|253|256|21.9|4?|6?|24.6|1007
Beef stew, canned|beef stew;stew|1 cup|232|220|15.7|2?|2.5?|11.5?|947
Shepherd's pie|shepherds pie;shepherd's pie;cottage pie|1 cup|230|290?|25?|4?|3?|17?|650?
Ramen noodles, whole package|ramen;instant ramen;ramen noodles;cup noodles;instant noodles|1 package|85|380?|54?|1.5?|2?|8?|1700?
Orange chicken|orange chicken;general tso's chicken;general tsos chicken;sweet and sour chicken|1 cup|180|470?|43?|18?|2?|22?|800?
Beef and broccoli|beef and broccoli;beef with broccoli|1 cup|217|250?|13?|5?|3?|19?|1000?
Lo mein|lo mein;chow mein|1 cup|136|180?|28?|3?|2?|6?|600?
Egg roll|egg roll;eggroll;*spring roll|1 roll|89|220?|24?|3?|2.3?|7?|420?
Sushi roll, California|*sushi;california roll;*sushi roll|8 pieces|200|260?|38?|6?|4?|8?|600?
Potato salad|potato salad|1/2 cup|125|179|14|3?|1.6?|3.4|662
Pasta salad|pasta salad;macaroni salad|1/2 cup|100|190?|21?|4?|1.2?|3?|350?
Chicken noodle soup, canned|chicken noodle soup;*chicken soup;*soup|1 cup|241|60|9.4|1?|0.7|3.1?|1106
Tomato soup, canned, made with water|tomato soup;canned tomato soup|1 cup|244|73|16.6|10?|0.5?|2.1|695
Vegetable soup, canned|vegetable soup;*minestrone;veggie soup|1 cup|241|67|12?|3.8?|0.7?|2.1?|822?
Clam chowder, New England|clam chowder;new england clam chowder;chowder|1 cup|248|164?|16.6|7?|1.5?|9.5?|992
Cream of mushroom soup, canned|cream of mushroom soup;mushroom soup|1 cup|244|102|9.3|0.4?|0.5?|1.9?|881
Lentil soup|lentil soup;*split pea soup;*bean soup|1 cup|248|160?|26?|4?|7?|10?|850?
# Sauces and spreads
Ketchup|ketchup;catsup|1 tbsp|15|15|3.6|3.2?|0|0.2?|178
Mustard|mustard|1 tsp|5|3|0.4|0.1?|0.2?|0.2?|56
Mayonnaise|mayo;mayonnaise|1 tbsp|14|99|0|0.1?|0|0|78
Barbecue sauce|barbecue sauce;bbq sauce|1 tbsp|16|24|2?|1.5?|0.2?|0.3?|128
Soy sauce|soy sauce|1 tbsp|16|8|1.4|0.1?|0.1?|1?|914
Salsa|salsa;pico de gallo|2 tbsp|32|8|2|1?|0.5?|0.5?|138
Spaghetti sauce|spaghetti sauce;tomato sauce;marinara;marinara sauce;pasta sauce|1/2 cup|125|109|14?|9?|2?|1.8|515
Gravy|gravy;brown gravy|1/4 cup|60|30?|3?|0.1?|0.2?|2?|325?
Ranch dressing|ranch;ranch dressing|2 tbsp|30|129?|1.8?|1.4?|0?|0.4?|270?
Italian dressing|italian dressing;*salad dressing;*dressing;vinaigrette|2 tbsp|30|138|2|2?|0|0|232
French dressing|french dressing|2 tbsp|32|134|6|5?|0|0|428
Olive oil|olive oil;*oil;vegetable oil;cooking oil|1 tbsp|14|119|0|0?|0|0|0
Honey|honey|1 tbsp|21|64|17.3|17.2?|0?|0.1?|1
Jam or jelly|jam;jelly;preserves;grape jelly;strawberry jam|1 tbsp|20|56|13.8|9.7?|0.2?|0.1?|6
Sugar|sugar;white sugar;teaspoon of sugar|1 tsp|4.2|16|4.2|4.2?|0?|0?|0?
Pancake syrup|syrup;pancake syrup;maple syrup|1 tbsp|20|47|12.3|4.3|0?|0|17
# Snacks and sweets
Potato chips|*chips;potato chips;crisps;bag of chips|1 oz|28|155|15|0.1?|1.2?|2|168
Tortilla chips|tortilla chips;corn chips;doritos|1 oz|28|139|17.8|0.3?|1.8?|2|150
Cheese puffs|cheese puffs;cheetos;cheese curls|1 oz|28|157|15?|0.8?|0.3?|2?|298?
Pretzels, hard|pretzels;pretzel;pretzel twists|10 pretzels|60|227|47.5|1.3?|1.7?|5.5|1029
Popcorn, air-popped|air popped popcorn;plain popcorn|3 cups|24|93|18.7|0.2?|3.5|2.9|0
Popcorn, popped in oil|popcorn;movie popcorn;microwave popcorn;buttered popcorn|3 cups|33|192|18.9|0.2?|3?|3|291
Saltine crackers|*crackers;saltines;saltine crackers|4 crackers|12|51|8.6|0.2?|0.4?|1.1|156
Graham crackers|graham cracker;graham crackers|2 squares|14|59|10.8|4.4?|0.4?|1|85
Cheese crackers|cheez its;cheez-its;cheese crackers;goldfish;goldfish crackers|1 oz|28|142?|16.5?|0.1?|0.7?|2.9?|280?
Rice cake|rice cake;rice cakes|1 cake|9|35|7.3|0.1?|0.4?|0.7?|29?
Granola bar, hard|granola bar|1 bar|28|134|18.3|8?|1.5|2.9?|83
Protein bar|protein bar|1 bar|60|210?|23?|6?|5?|20?|200?
Trail mix with chocolate|trail mix|1/4 cup|37|177|16.4|12?|2?|5.2?|44
Beef jerky|beef jerky;jerky|1 oz|28|116?|3.1?|2.6?|0.5?|9.4?|506?
Chocolate chip cookies|*cookie;*cookies;chocolate chip cookie;chocolate chip cookies|1 cookie|10|45|7.3|3.5?|0.4?|0.5|23
Oatmeal cookie|oatmeal cookie;oatmeal cookies;oatmeal raisin cookie|1 cookie|25|113|17.2|6?|0.7?|1.6?|96
Sandwich cookies|oreo;oreos;sandwich cookie;sandwich cookies|3 cookies|30|141|21.1|12?|1?|1.4|180
Sugar cookie|sugar cookie;sugar cookies|1 cookie|15|72|10.2|4.1|0.1?|0.8?|70
Brownie|brownie;brownies|1 brownie|56|227|36|20.5?|1.2|3|175
Doughnut, glazed|*donut;*doughnut;glazed donut;glazed doughnut;*donuts;*doughnuts;krispy kreme|1 doughnut|60|239|26.6|14?|0.7?|3.8|205
Doughnut, cake|cake donut;cake doughnut;old fashioned donut|1 doughnut|47|196|23.4|8?|0.7?|2.4|257
Danish, cheese|danish;cheese danish;*pastry|1 danish|71|266|26.4|5?|0.7?|5.7?|320
Cinnamon roll|cinnamon roll;cinnamon bun;sweet roll|1 roll|60|223|30.5|19?|1.4?|3.7|230?
Blueberry muffin|*muffin;blueberry muffin|1 muffin|57|224|27.4|14?|1.5?|3.1|255
Chocolate cake with frosting|chocolate cake;*cake;*piece of cake;*birthday cake;*slice of cake;*cupcake|1 piece|64|235|35|26?|1.8|3|214
Pound cake|pound cake|1 slice|28|109|14|8?|0.1|2|111
Angel food cake|angel food cake|1 piece|50|129|29|15.3|0.1|3|255
Coffee cake|coffee cake;coffeecake|1 piece|63|263|29|13?|1.3|4|221
Cheesecake|cheesecake;cheese cake|1 piece|80|257|20.4|17?|0.3?|4?|166
Apple pie|apple pie;*pie;*slice of pie;*cherry pie|1 slice|117|277|39.8|18?|1.9?|2.2|247
Pumpkin pie|pumpkin pie|1 slice|109|229|29.8|15?|2?|4.3|245
Pecan pie|pecan pie|1 slice|113|452|64.6|32?|2.4|4.5?|296
Ice cream, vanilla|ice cream;vanilla ice cream;scoop of ice cream;*chocolate ice cream|1/2 cup|66|133|16|14?|0|2|53
Frozen yogurt|frozen yogurt;froyo|1/2 cup|72|117|17.4|17?|0?|2.9?|63
Sherbet|sherbet;*sorbet|1/2 cup|74|102|22|18?|0|1|34
Popsicle|popsicle;ice pop;freezer pop|1 pop|52|41?|10?|7?|0?|0?|4?
Milk chocolate bar|*chocolate;*chocolate bar;*candy bar;milk chocolate;hershey bar|1 bar|44|235|26.1|22.7?|1.5?|3|36
Dark chocolate|dark chocolate|1 oz|28|164?|14.9|10.3?|2.3?|1.7?|3?
Chocolate candies, candy-coated|m&m;m&ms;m & ms|1 small bag|48|233|34.1|30?|1.3?|2.1|29?
Chocolate caramel nut bar|snickers;snickers bar|1 bar|52|250?|32?|26?|1?|4?|125?
Hard candy|hard candy;*candy;peppermint;lollipop|3 pieces|18|72|17.6|11?|0?|0?|7?
Marshmallows|marshmallow;marshmallows|4 marshmallows|29|92|23.6|16.7?|0?|0.5?|14
Gelatin dessert|jello;jell-o;gelatin|1/2 cup|135|84|19.2|18?|0?|1.6?|57
Pudding, vanilla|pudding;vanilla pudding;pudding cup|4 oz|113|147?|24.8|19?|0?|2.6?|153
Chocolate pudding|chocolate pudding|1/2 cup|142|170|28?|18?|1?|4.5?|146?
# Drinks
Water|water;glass of water;sparkling water;seltzer|8 fl oz|237|0|0|0|0|0|5?
Cola|*soda;cola;coke;pepsi;*pop;coca cola;soft drink;dr pepper|12 fl oz|370|152|38|38?|0|0|15
Diet cola|diet soda;diet coke;coke zero;diet pepsi;diet pop;zero sugar soda|12 fl oz|355|4|0|0?|0|0|21
Lemon-lime soda|sprite;7up;7 up;lemon lime soda|12 fl oz|368|147|38|33?|0|0|40
Ginger ale|ginger ale|12 fl oz|366|124|32|32?|0|0|26
Root beer|root beer|12 fl oz|370|152|39|39?|0|0|48
Orange soda|orange soda;fanta|12 fl oz|372|179|46|46?|0|0|45
Lemonade|lemonade|8 fl oz|248|99|26|25?|0.2|0|7
Fruit punch|fruit punch;fruit drink;hawaiian punch;kool aid;kool-aid;hi-c|8 fl oz|248|117|30|28?|0.2|0|55
Sports drink|gatorade;sports drink;powerade|12 fl oz|360|97?|24?|20?|0?|0?|145?
Energy drink|energy drink;red bull;monster|8 fl oz|240|105|26?|26?|0?|0.6?|100?
Orange juice|orange juice;oj;*juice|8 fl oz|248|112|26|20.2|0.5|2|2
Apple juice|apple juice;apple cider|8 fl oz|248|117|29|24?|0.2|0|7
Grape juice|grape juice|8 fl oz|253|154|38|36?|0.3|1|8
Cranberry juice cocktail|cranberry juice;cranberry juice cocktail|8 fl oz|253|144|36|30?|0.3|0|5
Pineapple juice|pineapple juice|8 fl oz|250|140|34|25?|0.5|1|3
Tomato or vegetable juice|tomato juice;v8;vegetable juice|8 fl oz|243|41?|10?|8?|1?|1.8?|650?
Coffee, black|coffee;black coffee;decaf;decaf coffee;espresso;americano|8 fl oz|237|5|1.3|0?|0|0|5
Latte, with 2% milk|latte;cappuccino;cafe latte|12 fl oz|360|150?|15?|14?|0?|10?|150?
Tea, no sugar|tea;hot tea;black tea;green tea;unsweet tea;unsweetened iced tea;*iced tea;herbal tea|8 fl oz|237|3|1.3|0?|0|0|7
Sweet tea|sweet tea;sweetened iced tea;sweet iced tea|12 fl oz|360|130?|33?|33?|0?|0?|15?
Hot chocolate|hot chocolate;hot cocoa;cocoa|1 cup|206|103|22|18?|2.5|3|148
Milkshake, chocolate|*milkshake;*shake;chocolate milkshake;chocolate shake|10 fl oz|283|336|59|52?|0.8|8.5|314
Milkshake, vanilla|vanilla milkshake;vanilla shake|11 fl oz|313|350|56|50?|0|12|299
Smoothie, fruit|*smoothie;fruit smoothie|12 fl oz|340|210?|50?|42?|4?|3?|40?
Eggnog|eggnog;egg nog|1 cup|254|342|34|21?|0|10|138
Beer|beer;can of beer|12 fl oz|355|146|13|0?|0.7|1|18
Light beer|light beer;lite beer|12 fl oz|354|99|5|0.3?|0|1|11
Red wine|red wine;*wine;glass of wine|5 fl oz|147|106|2.9|0.9?|0|0|7
White wine|white wine|5 fl oz|147|100|1.4|1.4?|0|0|7
Liquor, 80 proof|vodka;rum;gin;whiskey;whisky;tequila;shot of vodka;shot of whiskey;bourbon|1.5 fl oz|42|97|0|0?|0|0|0
`;
const NUTRIENTS = ['Calories', 'Carbohydrate', 'Sugar', 'Fiber', 'Protein', 'Sodium']; const GROUPS = { Grains: 'Grains', Bread: 'Grains', Breakfast: 'Grains', 'Eggs and dairy': 'Dairy', 'Meat and fish': 'Protein', 'Beans, nuts and tofu': 'Protein', Fruit: 'Fruit', Vegetables: 'Vegetables', Meals: 'Other', 'Sauces and spreads': 'Other', 'Snacks and sweets': 'Sweets', Drinks: 'Drinks' };
const amount = (x) => { const m = /^(\d+) (\d+)\/(\d+)$/.exec(x) ?? /^()(\d+)\/(\d+)$/.exec(x); return m ? Number(m[1] || 0) + m[2] / m[3] : Number(x); };
/** One food per line above, in the shape of a Foods row, with its numbers (n) and the names of the numbers nobody checked (open). */
export const EVERYDAY = (() => {
  const out = []; let shelf = '';
  for (const line of TEXT.split('\n')) {
    if (line.startsWith('# ')) { shelf = line.slice(2); continue; } if (!line) continue;
    const [Name, words, serving, g, ...nums] = line.split('|'); const [, q, unit] = /^([\d./ ]*\d) (.+)$/.exec(serving); const size = amount(q); const list = words.split(';').filter(Boolean);
    const count = !/^(?:cups?|oz|fl oz|tbsp|tsp)$/.test(unit); const one = unit === 'cups' ? 'cup' : unit;
    out.push({ Name, shelf, words: list.map((w) => w.replace(/^\*/, '')), loose: list.filter((w) => w.startsWith('*')).map((w) => w.slice(1)), FoodGroup: GROUPS[shelf], FoodType: shelf === 'Drinks' ? 'Beverage' : 'Food', ServingSize: count ? 1 : size, ServingUnit: count && size !== 1 ? `${q} ${unit}` : one, GramsPerServing: Number(g), GramsPerCup: one === 'cup' ? Number(g) / size : one === 'tbsp' ? (Number(g) / size) * 16 : one === 'tsp' ? (Number(g) / size) * 48 : one === 'fl oz' ? (Number(g) / size) * 8 : null, GramsEach: count && size >= 1 ? Number(g) / size : count ? Number(g) / size : null, DataFrom: 'USDA',
      n: Object.fromEntries(NUTRIENTS.map((k, i) => [k, parseFloat(nums[i])])), // With no carbs at all there is no sugar and no fiber to check.
      open: NUTRIENTS.filter((k, i) => nums[i].endsWith('?') && !(['Sugar', 'Fiber'].includes(k) && nums[1] === '0' && parseFloat(nums[i]) === 0)) });
  }
  return out;
})();
