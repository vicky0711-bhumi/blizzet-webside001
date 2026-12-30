import type { Product } from '../types';

export interface ProductHindiReview {
  id: string;
  author: string;
  city: string;
  rating: 4 | 5;
  title: string;
  comment: string;
  date: string;
  language: 'hinglish' | 'en';
  verified: boolean;
}

export interface ProductRatingSummary {
  averageRating: number;
  totalReviewCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

interface ReviewTemplate {
  rating: 4 | 5;
  title: string;
  comment: string;
}

// ==================== LARGE UNIQUE INDIAN NAME POOLS ====================

const FEMALE_FIRST_NAMES = [
  'Aanya', 'Aditi', 'Akanksha', 'Ananya', 'Ankita', 'Anushka', 'Aparna', 'Archana',
  'Ayushi', 'Bhavna', 'Chahat', 'Charu', 'Deepika', 'Devika', 'Diksha', 'Disha',
  'Diya', 'Ekta', 'Garima', 'Gauri', 'Gunjan', 'Harsha', 'Heena', 'Ishika',
  'Jahnvi', 'Juhi', 'Jyoti', 'Kanika', 'Kashish', 'Kavya', 'Khushi', 'Kritika',
  'Lavanya', 'Madhuri', 'Mahi', 'Mansi', 'Meenakshi', 'Mitali', 'Monika', 'Muskaan',
  'Nandini', 'Navya', 'Niharika', 'Nupur', 'Palak', 'Parul', 'Prachi', 'Pragya',
  'Pranali', 'Preeti', 'Radhika', 'Rashmi', 'Raveena', 'Reema', 'Rhea', 'Ritu',
  'Roshni', 'Sachi', 'Sakshi', 'Saloni', 'Samiksha', 'Sanjana', 'Sanskriti', 'Sapna',
  'Saumya', 'Shalini', 'Shreya', 'Siddhi', 'Sonali', 'Sonam', 'Srishti', 'Stuti',
  'Sukanya', 'Sunidhi', 'Supriya', 'Swati', 'Tanya', 'Trisha', 'Urvashi', 'Vaishnavi',
  'Vandana', 'Varsha', 'Vidhi', 'Vishakha', 'Yamini', 'Yashika', 'Zoya'
];

const MALE_FIRST_NAMES = [
  'Aarav', 'Abhinav', 'Abhishek', 'Aditya', 'Ajay', 'Akash', 'Akhil', 'Aman',
  'Aniket', 'Anirudh', 'Ankit', 'Anshul', 'Anurag', 'Arnav', 'Aryan', 'Ashish',
  'Ashwin', 'Atharva', 'Ayush', 'Bhavesh', 'Chirag', 'Darshan', 'Devansh', 'Dhruv',
  'Divyansh', 'Gautam', 'Harshit', 'Hemant', 'Himanshu', 'Ishaan', 'Jatin', 'Jayesh',
  'Kabir', 'Kartik', 'Kaushal', 'Keshav', 'Kunal', 'Lakshay', 'Lokesh', 'Madhav',
  'Manan', 'Mayank', 'Mihir', 'Mudit', 'Naman', 'Naveen', 'Neeraj', 'Nishant',
  'Omkar', 'Pankaj', 'Parth', 'Piyush', 'Prabal', 'Prakhar', 'Pranav', 'Prashant',
  'Prateek', 'Priyansh', 'Puneet', 'Raghav', 'Rajat', 'Rajeev', 'Rakesh', 'Ranbir',
  'Ravi', 'Rishabh', 'Rohan', 'Ronak', 'Rupesh', 'Sachin', 'Sahil', 'Saket',
  'Samar', 'Sameer', 'Sanket', 'Sarthak', 'Satyam', 'Shaurya', 'Shivam', 'Shlok',
  'Shubham', 'Soham', 'Sumit', 'Sunny', 'Suraj', 'Tarun', 'Uday', 'Utkarsh',
  'Vaibhav', 'Varun', 'Vedant', 'Vikram', 'Vinay', 'Vipul', 'Vishal', 'Yash', 'Yuvraj'
];

const LAST_NAMES = [
  'Agarwal', 'Ahuja', 'Arora', 'Awasthi', 'Bajaj', 'Banerjee', 'Bansal', 'Batra',
  'Bhardwaj', 'Bhatia', 'Bhatt', 'Bisht', 'Chatterjee', 'Chauhan', 'Chawla', 'Chopra',
  'Choudhary', 'Das', 'Dave', 'Desai', 'Deshmukh', 'Dhawan', 'Dixit', 'Dubey',
  'Dutta', 'Gandhi', 'Garg', 'Ghosh', 'Gill', 'Goel', 'Goswami', 'Grover',
  'Gupta', 'Iyer', 'Jain', 'Jaiswal', 'Jha', 'Joshi', 'Kapoor', 'Kaur',
  'Khanna', 'Khurana', 'Kohli', 'Kulkarni', 'Mahajan', 'Malhotra', 'Malik', 'Mehta',
  'Menon', 'Mishra', 'Mittal', 'Modi', 'Mukherjee', 'Nair', 'Nanda', 'Nayak',
  'Negi', 'Oberoi', 'Pandey', 'Parekh', 'Patel', 'Pathak', 'Patil', 'Pillai',
  'Puri', 'Raina', 'Rajput', 'Rana', 'Rao', 'Rastogi', 'Rathore', 'Rawat',
  'Reddy', 'Roy', 'Sabharwal', 'Sachdeva', 'Saini', 'Saxena', 'Sen', 'Sethi',
  'Shah', 'Sharma', 'Shekhawat', 'Shetty', 'Shukla', 'Singh', 'Singhal', 'Sinha',
  'Solanki', 'Soni', 'Srivastava', 'Tandon', 'Thakkar', 'Thakur', 'Tiwari', 'Tripathi',
  'Trivedi', 'Tyagi', 'Upadhyay', 'Vaidya', 'Verma', 'Vyas', 'Wadhwa', 'Yadav'
];

const CITIES = [
  'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Ahmedabad', 'Pune', 'Jaipur', 'Surat',
  'Lucknow', 'Chandigarh', 'Indore', 'Bhopal', 'Vadodara', 'Rajkot', 'Noida', 'Gurugram',
  'Dehradun', 'Kochi', 'Nagpur', 'Varanasi', 'Agra', 'Jodhpur', 'Udaipur', 'Patna',
  'Kanpur', 'Ludhiana', 'Nashik', 'Visakhapatnam', 'Coimbatore', 'Mysuru', 'Raipur', 'Ranchi',
  'Guwahati', 'Amritsar', 'Bhubaneswar', 'Thiruvananthapuram'
];

const DATES = [
  '2 days ago',
  '3 days ago',
  '4 days ago',
  '5 days ago',
  '6 days ago',
  '1 week ago',
  '9 days ago',
  '12 days ago',
  '2 weeks ago',
  '3 weeks ago',
  '1 month ago'
];

// ==================== EXPANDED HINGLISH REVIEW TEMPLATES ====================

const HINGLISH_TEMPLATES: Record<'jacket' | 'sweater' | 'coord' | 'bogo', ReviewTemplate[]> = {
  jacket: [
    { rating: 5, title: 'Mast fitting aur solid quality', comment: 'Sach me is {ITEM} ka look bilkul showroom wala hai. {COLOR} shade real life me aur bhi sharp lagta hai.' },
    { rating: 5, title: 'Ummeed se kaafi behtar nikli', comment: 'Online order karte waqt thoda doubt tha par parcel open karte hi maza aa gaya. {SIZE} fitting ekdum accurate aayi.' },
    { rating: 5, title: 'Price ke hisaab se best jacket', comment: 'Zipper, stitching aur andar ki lining sab top notch hai. Daily travel aur office dono ke liye badiya {ITEM} hai.' },
    { rating: 4, title: 'Look ekdum classy aata hai', comment: 'Delivery fast thi aur folding bhi neat mili. Blue jeans pe pehno to kaafi smart vibe aati hai.' },
    { rating: 5, title: 'Pehli baar order kiya, full khush', comment: 'Is budget me aisi heavy finishing expect nahi ki thi. Iska {DETAIL} touch sabse zyada pasand aaya.' },
    { rating: 5, title: 'Bike aur trip dono me best', comment: 'Subah-shaam ride pe pehen ke gaya, hawa bilkul block karta hai aur andar se soft feel deta hai.' },
    { rating: 4, title: 'Achi quality hai daily use ke liye', comment: 'Kapda smooth hai aur weight zyada heavy bhi nahi. Thoda relaxed fit chahiye to ek size bada lena sahi rahega.' },
    { rating: 5, title: 'Colleagues ne bhi link manga', comment: 'Office me sab pooch rahe the kahan se li. {COLOR} color kaafi unique aur rich dikhta hai.' },
    { rating: 5, title: 'Pehli wash ke baad bhi naya look', comment: 'Dhulne ke baad bhi color bilkul fade nahi hua aur shape waisa hi hai. Paisa vasool {ITEM} hai.' },
    { rating: 5, title: 'Deep pockets aur clean cuts', comment: 'Phone aur wallet aaram se fit ho jate hain. Collar aur sleeves ki finishing kaafi neat lagi.' },
    { rating: 4, title: 'Design kaafi modern aur clean hai', comment: 'Cargo ya chinos dono ke sath {ITEM} mast janchti hai. Evening outings ke liye perfect choice.' },
    { rating: 5, title: 'Dobara bhi isi brand se shopping karunga', comment: 'Is range me aisi boutique-style {ITEM} milna mushkil hai. Blizzet ki packing aur quality dono sahi nikli.' },
    { rating: 5, title: 'Sardi aur hawa dono se bachaav', comment: 'Iska {DETAIL} finish pehenne me bahut cozy lagta hai. Sham ki thandi hawa me bilkul kaam aata hai.' },
    { rating: 5, title: 'Photo aur real piece same to same', comment: 'Jo image me dikhaya tha wahi exact {COLOR} tone aaya hai. Koi color difference nahi mila.' },
    { rating: 4, title: 'Sahi rate me branded feel', comment: 'Bahar mall me isse double rate bolte hain. {SIZE} size mere shoulders pe ekdum theek baitha.' },
    { rating: 5, title: 'Gift diya tha, bahut pasand aaya', comment: 'Brother ke birthday pe {COLOR} mangwayi thi, usko fitting aur {DETAIL} design bahut bha gaya.' },
    { rating: 5, title: 'Zero loose threads, neat stiching', comment: 'Har seam aur button check kiya, ekdum clean kaam hai. Weekend trip ke liye turant ready outfit ban jata hai.' },
    { rating: 5, title: 'Lightweight par warm feel', comment: 'Zyada bulky nahi lagti par body ko aaram se garam rakhti hai. Daily wear ke liye top pick hai.' }
  ],
  sweater: [
    { rating: 5, title: 'Bahut mulayam aur bilkul itch-free', comment: 'Ye {ITEM} skin pe bilkul chubhta nahi hai. {COLOR} shade kaafi sober aur premium lagta hai.' },
    { rating: 5, title: 'Fitting aur knit texture dono lajawab', comment: 'Jaisa website pe dikhaya tha waisa hi same piece mila. {SIZE} size bilkul crisp fit hua.' },
    { rating: 4, title: 'Budget friendly aur stylish look', comment: 'Knit dense hai aur delivery 4 din me mil gayi. Price ke hisaab se solid deal hai.' },
    { rating: 5, title: 'Office aur casual dono ke liye badiya', comment: 'Formal shirt pe layer karo ya plain tee ke upar, dono tarah smart dikhta hai.' },
    { rating: 5, title: 'Pattern aur finishing kaafi alag hai', comment: 'Is {ITEM} ka {DETAIL} design real life me aur bhi classy dikhta hai. Packing bhi clean thi.' },
    { rating: 4, title: 'Roz pehenne layak comfortable knit', comment: 'Mild winter aur AC office dono me mast kaam karta hai. Main dusra color lene ka bhi soch raha hu.' },
    { rating: 5, title: '100% paisa vasool sweater', comment: 'Neck aur cuffs ka rib elastic tight rehta hai, dheela nahi padta. Highly recommended!' },
    { rating: 5, title: 'Wash ke baad bhi koi lint nahi', comment: 'Gentle wash kiya tha, na bobbles aaye na shrink hua. Sach me achi wool-feel quality hai.' },
    { rating: 5, title: 'Gifting ke liye mast option', comment: 'Papa ke liye {COLOR} order kiya tha, unhe warmth aur soft touch dono bahut pasand aaya.' },
    { rating: 4, title: 'Decent warmth aur clean look', comment: 'Is rate me itni thick aur clean knitting kam hi milti hai. Daily wear ke liye sahi {ITEM} hai.' },
    { rating: 5, title: 'Doston ne bhi compliment diya', comment: 'Pehli baar pehna to sabne poocha naya liya kya. {COLOR} tone face pe kaafi acha khilta hai.' },
    { rating: 5, title: 'Length aur sleeves bilkul sahi', comment: 'Aksar sleeves chhoti pad jati hain par isme {SIZE} length ekdum proper mili. Bahut comfortable hai.' },
    { rating: 5, title: 'Softness pehle din se hi mast', comment: 'Bag se nikalte hi ekdum smooth hand-feel mila. Bina inner ke bhi aaram se pehen sakte hain.' },
    { rating: 4, title: 'Value pack winter essential', comment: 'Color fastness achi hai aur stitching kahin se khinchi hui nahi hai. Timely delivery ke sath mila.' },
    { rating: 5, title: 'Travel bag ke liye compact aur warm', comment: 'Hill station trip me le gaya tha, kam jagah gherne ke baad bhi achi garmi deta hai.' },
    { rating: 5, title: 'Showroom jaisi finish ghar baithe', comment: 'Blizzet se pehla order tha aur quality dekh ke bharosa ban gaya. {DETAIL} look kaafi subtle hai.' }
  ],
  coord: [
    { rating: 5, title: 'Ekdum boutique designer look!', comment: 'Is {ITEM} ka kapda itna soft hai ki subah se raat tak pehen ke rakh sakte ho. {COLOR} color super graceful hai.' },
    { rating: 5, title: 'Top aur bottom dono ka fall perfect', comment: 'Wide-leg trousers aur sweater top ki pairing bahut classy lagti hai. Brunch aur travel ke liye best outfit.' },
    { rating: 4, title: 'Har rupaye ki sahi keemat', comment: 'Timely delivery mili aur stitching ekdum clean hai. Thoda relaxed silhouette hai jo winter co-ords me acha dikhta hai.' },
    { rating: 5, title: 'Family get-together me sabne tareef ki', comment: 'Pehli baar pehna tha aur sabne poocha kahan se liya. Real life me {COLOR} aur zyada pretty lagta hai.' },
    { rating: 5, title: 'Super cozy aur effortless style', comment: 'Airport look ho ya café outing, 2 minute me ready ho jate ho. Wash ke baad bhi color fresh raha.' },
    { rating: 4, title: 'Acha matching winter co-ord set', comment: 'Is budget me top-bottom same tone milna mushkil hota hai. {SIZE} size comfortably fit hua.' },
    { rating: 5, title: 'Ek aur shade lene ka plan hai', comment: 'Quality dekh ke dil khush ho gaya. Size chart check karke mangaya tha, bilkul exact fit aaya.' },
    { rating: 5, title: 'Photos se zyada khubsurat nikla', comment: '{COLOR} shade bahut hi elegant dikhta hai. {DETAIL} ki wajah se aur bhi premium feel aata hai.' },
    { rating: 5, title: 'Soft aur breathable winter knit', comment: 'Body ko cling nahi karta aur na hi bhaari lagta hai. Pure din pehenne ke liye ekdum aramdayak.' },
    { rating: 5, title: 'Packaging aur finish dono A-one', comment: 'Clean zip pouch me aaya aur smell bhi fresh thi. Elastic waistband bilkul tight nahi lagta.' },
    { rating: 4, title: 'Stylish aur modest fit mila', comment: 'Length kaafi decent hai aur sleeves bhi full hain. Sneakers ke sath pair karke mast lagta hai.' },
    { rating: 5, title: 'Meri sister ko bhi bahut pasand aaya', comment: 'Mera {ITEM} dekh ke behen ne bhi apne liye same set order kiya hai. {COLOR} tone kaafi rich hai.' },
    { rating: 5, title: 'Bilkul shrink ya stretch nahi hua', comment: 'Ek baar gentle wash kar chuki hu, fitting abhi bhi same hai. Solid quality mila is price me.' },
    { rating: 5, title: 'Festive aur weekend dono ke liye hit', comment: 'Minimal accessories ke sath hi pura look complete ho jata hai. Truly worth every rupee!' }
  ],
  bogo: [
    { rating: 5, title: 'Best Buy 1 Get 1 combo deal!', comment: 'Is {ITEM} ke dono pieces bahut hi soft aur cozy nikle. Is price me sach me steal deal mil gayi.' },
    { rating: 5, title: 'Apne aur behen ke liye perfect combo', comment: 'Ek khud rakha aur ek sister ko diya—dono pe prints aur {COLOR} tones super cute lage.' },
    { rating: 4, title: 'Dono sweaters ki quality badiya', comment: 'Delivery fast thi aur folding saaf mili. Knitting tight hai, sardi ke liye mast option hai.' },
    { rating: 5, title: 'Offer se zyada achi quality nikli', comment: 'BOGO offer dekh ke laga tha fabric halka hoga, par dono sweaters kaafi thick aur warm aaye.' },
    { rating: 5, title: 'Holiday photos ke liye dreamy set', comment: 'Winter party aur family photos me sabko pasand aaya. {DETAIL} print ekdum sharp aur clean hai.' },
    { rating: 4, title: 'Cute pattern aur pyara fit', comment: 'Size {SIZE} bilkul sahi aaya aur cuffs pe achi grip hai. Roz pehenne me kaafi soft lagta hai.' },
    { rating: 5, title: 'Agli baar aur colors order karungi', comment: 'Dono pieces without any defect receive hue. Is rate me aisa BOGO set milna rare hai.' },
    { rating: 5, title: 'Double maza ek hi price me', comment: 'Ek sweater ke price me do branded look wale pieces mil gaye. Packing aur delivery dono timely thi.' },
    { rating: 5, title: 'Couple twinning ke liye bhi mast', comment: 'Humne festive outing ke liye mangaya tha, fitting aur warmth dono jabardast nikle.' },
    { rating: 4, title: 'Colorfade ya lint kuch nahi aaya', comment: 'Pehli baar pehenne ke baad halka wash kiya, prints bilkul intact hain. Worth buying combo!' },
    { rating: 5, title: 'Ghar me sabko designs pasand aaye', comment: 'Festive theme ka {DETAIL} kaafi subtle aur classy lagta hai, over nahi dikhta.' },
    { rating: 5, title: 'Super warm aur lightweight knit', comment: 'Thand me inner ke bina bhi comfortable warmth deta hai. Friends ne bhi link poocha.' }
  ]
};

// ==================== EXPANDED PURE ENGLISH REVIEW TEMPLATES ====================

const ENGLISH_TEMPLATES: Record<'jacket' | 'sweater' | 'coord' | 'bogo', ReviewTemplate[]> = {
  jacket: [
    { rating: 5, title: 'Sharp tailoring and solid build', comment: 'The {COLOR} {ITEM} looks neatly structured right out of the packet. Clean seams, smooth hardware, and a true {SIZE} fit.' },
    { rating: 5, title: 'Exceeded my expectations', comment: 'Light enough for everyday commuting yet structured enough to elevate jeans or chinos. Easily worth more than the price.' },
    { rating: 4, title: 'Reliable everyday outerwear', comment: 'Material feels sturdy and arrived within the promised delivery window. Checking the measurements helped me pick {SIZE} cleanly.' },
    { rating: 5, title: 'Accurate shade & clean pockets', comment: 'Matches the listing photos closely. Pockets hold a phone securely and the {DETAIL} finish feels thoughtfully done.' },
    { rating: 5, title: 'Looks far more expensive', comment: 'Bought this for a weekend getaway and ended up wearing it nearly every day. Holds its structure nicely.' },
    { rating: 4, title: 'Comfortable with room to layer', comment: 'Relaxed silhouette without looking boxy. Soft inner lining makes it easy to throw over any tee.' },
    { rating: 5, title: 'Impressive finishing all around', comment: 'Even stitching along the cuffs and collar with zero stray threads. Very happy with this Blizzet piece.' },
    { rating: 5, title: 'Great balance of style and warmth', comment: 'Blocks evening breeze cleanly while remaining breathable indoors. Quickly became my go-to {ITEM}.' }
  ],
  sweater: [
    { rating: 5, title: 'Soft knit with zero skin irritation', comment: 'This {COLOR} {ITEM} feels gentle right against the skin and keeps a clean drape through the day.' },
    { rating: 5, title: 'Clean, timeless winter staple', comment: 'True {SIZE} fit with sturdy ribbing on the sleeves and hem. Pairs effortlessly with denim or tailored trousers.' },
    { rating: 4, title: 'Solid knitwear for the price', comment: 'Arrived neatly folded and matched the product photos well. Good mid-weight warmth for cool mornings.' },
    { rating: 5, title: 'Even weave and durable feel', comment: 'The {DETAIL} texture looks crisp in person and has held up without pilling after wearing.' },
    { rating: 5, title: 'Smart-casual ready out of the box', comment: 'Works cleanly layered over a collared shirt for work or worn solo on weekends. Great value.' },
    { rating: 4, title: 'Relaxed shoulders and good length', comment: 'Sleeves hit right at the wrist and the fabric stayed soft after a gentle wash.' },
    { rating: 5, title: 'Color looks rich in daylight', comment: 'Was worried the {COLOR} shade might look dull, but it has a very flattering tone in natural light.' },
    { rating: 5, title: 'Cozy without feeling bulky', comment: 'Packs neatly for travel and keeps you warm during chilly evenings. Would gladly buy another shade.' }
  ],
  coord: [
    { rating: 5, title: 'Effortless matching silhouette', comment: 'The {COLOR} {ITEM} drapes nicely and stays comfortable all day. Looks put-together in seconds.' },
    { rating: 5, title: 'Boutique finish at a great price', comment: 'Both the top and trousers fit harmoniously in {SIZE}. Soft knit texture and very flattering cut.' },
    { rating: 4, title: 'Warm, soft & neatly packed', comment: 'Delivered on schedule and true to the studio photos. Relaxed drape works wonderfully for travel.' },
    { rating: 5, title: 'Received multiple compliments', comment: 'Wore this set on an outstation trip and it stayed cozy from morning till night. Lovely {DETAIL} detailing.' },
    { rating: 5, title: 'True to color and gentle on skin', comment: 'Doesn’t cling awkwardly and feels breathable indoors. Easy five-star purchase.' },
    { rating: 4, title: 'Practical everyday winter set', comment: 'Top and bottom share the exact same {COLOR} dye lot and the fabric weight feels balanced.' },
    { rating: 5, title: 'Flattering high-waist trouser cut', comment: 'The waistband sits comfortably without rolling, and the knit feels smooth after washing.' },
    { rating: 5, title: 'Instant polished outfit', comment: 'No guesswork styling needed—just add sneakers or flats and you look completely dressed up.' }
  ],
  bogo: [
    { rating: 5, title: 'Unbeatable Buy 1 Get 1 deal', comment: 'Both pieces in this {ITEM} arrived neatly folded with soft, cozy knitting. Genuine value for money.' },
    { rating: 5, title: 'Thoughtful festive gift set', comment: 'Kept one for myself and gifted the second—both {SIZE} pieces look cheerful and well tailored.' },
    { rating: 4, title: 'Crisp motifs & cozy texture', comment: 'The {DETAIL} knit patterns look neat up close and both sweaters feel warm for winter evenings.' },
    { rating: 5, title: 'Quality surprised me on a BOGO', comment: 'Expected lighter fabric on a two-pack offer, yet both sweaters feel genuinely substantial and soft.' },
    { rating: 5, title: 'Soft, vibrant & picture-ready', comment: 'Matches the listing colors closely and feels gentle against the skin right out of the bag.' },
    { rating: 5, title: 'Both pieces fit accurately', comment: 'Zero sizing inconsistency between the two sweaters—both drape comfortably and look festive.' }
  ]
};

// ==================== DETERMINISTIC PRNG & PRODUCT DETAIL EXTRACTORS ====================

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle<T>(arr: T[], rand: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const KNOWN_COLORS = [
  'Teal Green',
  'Olive Green',
  'Sage Green',
  'Navy Blue',
  'Sky Blue',
  'Dusty Blue',
  'Light Blue',
  'Deep Teal',
  'Dark Brown',
  'Chocolate Brown',
  'Dusty Rose',
  'Blush Pink',
  'Dusty Pink',
  'Crimson Red',
  'Lavender Purple',
  'Ivory White',
  'Black',
  'White',
  'Beige',
  'Brown',
  'Grey',
  'Cream',
  'Pink',
  'Red',
  'Blue'
];

function extractColorHint(product: Product): string {
  const firstColor = product.colors?.[0]?.name?.trim();
  if (firstColor && firstColor.toLowerCase() !== 'default' && firstColor.length <= 24) {
    return firstColor;
  }
  const n = product.name || '';
  for (const c of KNOWN_COLORS) {
    if (n.toLowerCase().includes(c.toLowerCase())) return c;
  }
  return 'signature';
}

function extractShortItemLabel(family: 'jacket' | 'sweater' | 'coord' | 'bogo', product: Product): string {
  const n = (product.name || '').toLowerCase();
  if (family === 'jacket') {
    if (n.includes('puffer')) return 'puffer jacket';
    if (n.includes('bomber')) return 'bomber jacket';
    if (n.includes('biker')) return 'biker jacket';
    if (n.includes('denim')) return 'denim jacket';
    if (n.includes('sherpa')) return 'sherpa jacket';
    if (n.includes('coat')) return 'winter coat';
    if (n.includes('overshirt')) return 'overshirt jacket';
    if (n.includes('leather')) return 'leather-style jacket';
    return 'jacket';
  }
  if (family === 'coord') {
    if (n.includes('3-piece')) return '3-piece co-ord set';
    if (n.includes('reindeer')) return 'reindeer co-ord set';
    return 'co-ord set';
  }
  if (family === 'bogo') {
    return 'sweater combo';
  }
  if (n.includes('turtleneck')) return 'turtleneck sweater';
  if (n.includes('pullover')) return 'pullover';
  if (n.includes('sweatshirt')) return 'sweatshirt';
  if (n.includes('cable knit')) return 'cable knit sweater';
  if (n.includes('half-zip') || n.includes('quarter-zip')) return 'zip sweater';
  return 'sweater';
}

function extractDetailHint(family: 'jacket' | 'sweater' | 'coord' | 'bogo', product: Product): string {
  const n = (product.name || '').toLowerCase();
  if (n.includes('fur-hooded') || n.includes('fur hooded')) return 'fur-hooded';
  if (n.includes('shearling')) return 'shearling-lined';
  if (n.includes('sherpa')) return 'sherpa-lined';
  if (n.includes('multi-pocket')) return 'multi-pocket';
  if (n.includes('quilted')) return 'quilted';
  if (n.includes('distressed')) return 'washed denim';
  if (n.includes('cable knit')) return 'cable-knit';
  if (n.includes('colorblock')) return 'colorblock';
  if (n.includes('patchwork')) return 'patchwork';
  if (n.includes('aztec')) return 'Aztec pattern';
  if (n.includes('reindeer')) return 'reindeer snowflake';
  if (n.includes('3-piece')) return '3-piece layered';
  if (n.includes('hooded')) return 'hooded';
  if (n.includes('zip')) return 'zip-neck';
  if (n.includes('striped')) return 'striped';
  if (family === 'jacket') return 'structured collar';
  if (family === 'coord') return 'relaxed knit';
  if (family === 'bogo') return 'festive knit';
  return 'ribbed knit';
}

function extractSizeHint(product: Product, seed: number): string {
  const validSizes = (product.sizes || []).filter(
    (s) => typeof s === 'string' && s.trim() && s.toLowerCase() !== 'default'
  );
  if (validSizes.length > 0) {
    return validSizes[seed % validSizes.length];
  }
  return ['S', 'M', 'L', 'XL'][seed % 4];
}

function fillTemplate(
  text: string,
  itemLabel: string,
  colorHint: string,
  detailHint: string,
  sizeHint: string
): string {
  return text
    .replace(/\{ITEM\}/g, itemLabel)
    .replace(/\{COLOR\}/g, colorHint)
    .replace(/\{DETAIL\}/g, detailHint)
    .replace(/\{SIZE\}/g, sizeHint);
}

/**
 * Generates unique, product-scoped Indian customer names by combining
 * disjoint first-name & surname permutations seeded strictly per product + slot.
 */
function buildUniqueProductReviewers(
  productSeed: number,
  preferFemale: boolean,
  count: number
): Array<{ name: string; city: string }> {
  const rand = mulberry32(productSeed ^ 0x9e3779b9);
  const femaleFirsts = seededShuffle(FEMALE_FIRST_NAMES, rand);
  const maleFirsts = seededShuffle(MALE_FIRST_NAMES, rand);
  const surnames = seededShuffle(LAST_NAMES, rand);
  const cities = seededShuffle(CITIES, rand);

  const usedFullNames = new Set<string>();
  const result: Array<{ name: string; city: string }> = [];

  // Product-unique prime strides prevent adjacent products from pairing identical names
  const surnameStride = 3 + (productSeed % 17);
  const cityOffset = productSeed % cities.length;

  for (let i = 0; i < count + 12 && result.length < count; i++) {
    const useFemale = preferFemale ? i % 5 !== 4 : i % 3 === 1;
    const pool = useFemale ? femaleFirsts : maleFirsts;
    const firstIdx = ((productSeed % pool.length) + i * (1 + (productSeed % 5))) % pool.length;
    const lastIdx = ((productSeed >> 4) + i * surnameStride) % surnames.length;
    const fullName = `${pool[firstIdx]} ${surnames[lastIdx]}`;

    if (usedFullNames.has(fullName)) continue;
    usedFullNames.add(fullName);

    result.push({
      name: fullName,
      city: cities[(cityOffset + i * 3) % cities.length]
    });
  }

  return result;
}

/**
 * Deterministic high-volume rating summary (~1,042–2,389 reviews per product)
 * so ProductCard, Similar Products, and ProductDetailPage stay 100% in sync.
 */
export function getProductRatingSummary(product: Product): ProductRatingSummary {
  const seed = hashString(`rating-summary|${product.id || ''}|${product.name || 'blizzet'}`);
  const rand = mulberry32(seed);

  // Unique total review count between 1,042 and 2,389 per product
  const totalReviewCount = 1042 + Math.floor(rand() * 1348);

  const p4 = 0.13 + rand() * 0.06; // 13%–19%
  const p3 = 0.024 + rand() * 0.018; // 2.4%–4.2%
  const p2 = 0.008 + rand() * 0.006; // 0.8%–1.4%
  const p1 = 0.003 + rand() * 0.004; // 0.3%–0.7%

  const c4 = Math.round(totalReviewCount * p4);
  const c3 = Math.round(totalReviewCount * p3);
  const c2 = Math.round(totalReviewCount * p2);
  const c1 = Math.max(4, Math.round(totalReviewCount * p1));
  const c5 = totalReviewCount - (c4 + c3 + c2 + c1);

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: c5,
    4: c4,
    3: c3,
    2: c2,
    1: c1
  };

  const weightedSum = 5 * c5 + 4 * c4 + 3 * c3 + 2 * c2 + 1 * c1;
  const averageRating = Number((weightedSum / totalReviewCount).toFixed(1));

  return { averageRating, totalReviewCount, distribution };
}

/**
 * Generate 5–7 unique deterministic reviews per product strictly in English script:
 * - Hinglish (Hindi written in English script): 3–5 reviews
 * - Pure English: 1–2 reviews
 * - Every product receives fresh unique customer names & product-tailored review copy.
 */
export function getProductHindiReviews(product: Product): {
  reviews: ProductHindiReview[];
  averageRating: number;
  totalReviewCount: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
} {
  const seed = hashString(`v3|${product.id || ''}|${product.name || 'blizzet'}|${product.categoryLabel || ''}`);
  const rand = mulberry32(seed);
  const summary = getProductRatingSummary(product);

  const lowerName = (product.name || '').toLowerCase();
  const lowerType = (product.productType || '').toLowerCase();

  const family: 'jacket' | 'sweater' | 'coord' | 'bogo' = lowerName.includes('buy 1 get 1')
    ? 'bogo'
    : lowerName.includes('co-ord') || lowerType.includes('co-ord')
      ? 'coord'
      : lowerName.includes('jacket') ||
          lowerName.includes('coat') ||
          lowerName.includes('overshirt') ||
          lowerType.includes('jacket')
        ? 'jacket'
        : 'sweater';

  const colorHint = extractColorHint(product);
  const itemLabel = extractShortItemLabel(family, product);
  const detailHint = extractDetailHint(family, product);
  const sizeHint = extractSizeHint(product, seed);

  // Total 5, 6, or 7 written reviews: always 1–2 English + rest Hinglish (Hindi in English script)
  const totalCount = 5 + (seed % 3); // 5, 6, or 7
  const englishCount = totalCount >= 7 ? 2 : 1 + ((seed >> 3) % 2); // 1 or 2
  const hinglishCount = totalCount - englishCount; // 3–5

  const hinglishShuffled = seededShuffle(HINGLISH_TEMPLATES[family], rand);
  const hinglishOffset = (seed % hinglishShuffled.length);
  const hinglishPool: ReviewTemplate[] = [];
  for (let i = 0; i < hinglishCount; i++) {
    hinglishPool.push(hinglishShuffled[(hinglishOffset + i) % hinglishShuffled.length]);
  }

  const enShuffled = seededShuffle(ENGLISH_TEMPLATES[family], rand);
  const enOffset = ((seed >> 5) % enShuffled.length);
  const enPool: ReviewTemplate[] = [];
  for (let i = 0; i < englishCount; i++) {
    enPool.push(enShuffled[(enOffset + i) % enShuffled.length]);
  }

  const preferFemale = family === 'coord' || family === 'bogo' || lowerName.includes('women');
  const reviewers = buildUniqueProductReviewers(seed, preferFemale, totalCount);

  const combinedTemplates: Array<{ tpl: ReviewTemplate; lang: 'hinglish' | 'en' }> = [
    ...hinglishPool.map((tpl) => ({ tpl, lang: 'hinglish' as const })),
    ...enPool.map((tpl) => ({ tpl, lang: 'en' as const }))
  ];
  const ordered = seededShuffle(combinedTemplates, rand);

  const reviews: ProductHindiReview[] = ordered.map(({ tpl, lang }, idx) => {
    const reviewer = reviewers[idx];
    const rating: 4 | 5 = tpl.rating;
    const date = DATES[Math.floor(rand() * DATES.length)];

    return {
      id: `${product.id}-rev-${idx}`,
      author: reviewer.name,
      city: reviewer.city,
      rating,
      title: fillTemplate(tpl.title, itemLabel, colorHint, detailHint, sizeHint),
      comment: fillTemplate(tpl.comment, itemLabel, colorHint, detailHint, sizeHint),
      date,
      language: lang,
      verified: true
    };
  });

  return {
    reviews,
    averageRating: summary.averageRating,
    totalReviewCount: summary.totalReviewCount,
    distribution: summary.distribution
  };
}
