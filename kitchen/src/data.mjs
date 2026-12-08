// Editable starter estimates, not tested recipe data or verified nutrition labels.
// Nutrients are per 100 g COOKED/ready-to-eat; price and stock use RAW grams.
export const ingredients = [
 ['chicken','อกไก่ไม่ติดหนัง','protein',165,31,0,3.6,0.75,90,''],
 ['pork','หมูสันใน','protein',143,26,0,3.5,0.75,170,''],
 ['fish','ปลานิลเนื้อแล่','protein',128,26,0,2.7,0.80,150,'ปลา'],
 ['shrimp','กุ้งแกะเปลือก','protein',99,24,0.2,0.3,0.80,240,'สัตว์น้ำเปลือกแข็ง'],
 ['tofu','เต้าหู้แข็ง','protein',144,17,2.8,8.7,0.95,70,'ถั่วเหลือง'],
 ['rice','ข้าวไรซ์เบอร์รี่','rice',150,3,32,1.2,3,65,''],
 ['broccoli','บรอกโคลี','vegetable',35,2.4,7.2,0.4,0.90,75,''],
 ['carrot','แครอท','vegetable',35,0.8,8.2,0.2,0.90,35,''],
 ['basil','ใบกะเพรา','vegetable',23,3.2,2.7,0.6,0.80,80,''],
 ['garlic','กระเทียม','seasoning',149,6.4,33,0.5,0.90,80,''],
 ['pepper','พริกไทย','seasoning',251,10.4,64,3.3,1,300,''],
 ['soy','ซีอิ๊วโซเดียมต่ำ','seasoning',53,8,5,0.1,1,55,'ถั่วเหลือง, ข้าวสาลี'],
 ['oil','น้ำมันรำข้าว','seasoning',884,0,0,100,1,75,''],
 ['lime','น้ำมะนาว','seasoning',25,0.4,8.4,0.1,1,90,''],
 ['chili','พริกสด','seasoning',40,1.9,8.8,0.4,0.90,80,''],
 ['shallot','หอมแดง','vegetable',72,2.5,16.8,0.1,1,65,''],
 ['lemongrass','ตะไคร้','vegetable',99,1.8,25.3,0.5,1,40,''],
 ['mint','ใบสะระแหน่','vegetable',44,3.3,8.4,0.7,1,100,''],
 ['fishsauce','น้ำปลาลดโซเดียม','seasoning',35,5,3,0,1,65,'ปลา'],
 ['sweetener','สารให้ความหวาน 0 kcal','seasoning',0,0,0,0,1,500,'']
].map(([id,name,category,kcal,protein,carbs,fat,yieldFactor,price,allergens]) => ({
 id,name,category,kcal,protein,carbs,fat,yieldFactor,price,stock:0,allergens,
 source:'ค่าตั้งต้นโดยประมาณ ต้องตรวจฉลากหรือแหล่งโภชนาการและทดลองชั่งจริง', verified:false
}));

export const starterStyles = [
 {name:'ผัดกะเพรา',items:[['basil',8],['garlic',4],['chili',2],['soy',8],['oil',3]],steps:'ผัดกระเทียมและพริกด้วยน้ำมันที่ชั่งไว้ เติมวัตถุดิบหลักและซีอิ๊ว ผัดให้สุกทั่วถึง ใส่ใบกะเพรา ชั่งแบ่งส่วนตามสูตร'},
 {name:'ย่างพริกไทย',items:[['pepper',0.5],['garlic',4],['soy',8],['oil',2]],steps:'หมักวัตถุดิบหลักกับกระเทียม พริกไทย และซีอิ๊ว ใช้น้ำมันตามสูตร ย่างให้สุกทั่วถึง ชั่งน้ำหนักสุกก่อนแบ่งกล่อง'},
 {name:'นึ่งมะนาว',items:[['lime',12],['garlic',4],['chili',2],['soy',8]],steps:'นึ่งวัตถุดิบหลักให้สุกทั่วถึง ผสมน้ำมะนาว กระเทียม พริก และซีอิ๊วเป็นซอส ชั่งแบ่งส่วนและราดซอสตามสูตร'}
];
