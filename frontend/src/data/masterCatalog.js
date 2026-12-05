/**
 * Built-in offline starter database of popular Indian Kirana, Bengali grocery,
 * and FMCG products for instant name autocomplete and offline barcode matching.
 */
export const STARTER_MASTER_PRODUCTS = [
  // Loose Staples, Rice, Dal, Flour, Sugar, Salt, Spices
  { name: 'Miniket Rice', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Gobindobhog Rice', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Swarna Rice', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Basmati Rice', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Banskati Rice', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Puffed Rice (Muri)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Flattened Rice (Chira)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Masoor Dal', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Moong Dal', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Arhar / Toor Dal', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Chana Dal', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Matar Dal', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Biuli Dal (Urad)', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Kabuli Chana', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Desi Chana (Kala Chana)', brand: 'Loose', unit: 'kg', category: 'Pulses' },
  { name: 'Besan (Gram Flour)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Suji (Semolina)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Maida (Refined Flour)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Sugar (Chini)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Jaggery (Gur)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Potato (Aloo)', brand: 'Fresh', unit: 'kg', category: 'Vegetables' },
  { name: 'Onion (Peyaj)', brand: 'Fresh', unit: 'kg', category: 'Vegetables' },
  { name: 'Garlic (Rosun)', brand: 'Fresh', unit: 'kg', category: 'Vegetables' },
  { name: 'Ginger (Ada)', brand: 'Fresh', unit: 'kg', category: 'Vegetables' },
  { name: 'Loose Mustard Oil', brand: 'Loose', unit: 'L', category: 'Oils' },
  { name: 'Loose Tea Leaf', brand: 'Loose', unit: 'kg', category: 'Beverages' },
  { name: 'Soya Chunks (Soyabean)', brand: 'Loose', unit: 'kg', category: 'Staples' },
  { name: 'Whole Jeera (Cumin)', brand: 'Loose', unit: 'kg', category: 'Spices' },
  { name: 'Whole Dhania (Coriander)', brand: 'Loose', unit: 'kg', category: 'Spices' },
  { name: 'Panch Phoron', brand: 'Loose', unit: 'kg', category: 'Spices' },
  { name: 'Mustard Seeds (Sorshe)', brand: 'Loose', unit: 'kg', category: 'Spices' },
  { name: 'Dry Red Chilli', brand: 'Loose', unit: 'kg', category: 'Spices' },
  { name: 'Peanuts (Badam)', brand: 'Loose', unit: 'kg', category: 'Snacks' },

  // Branded Atta, Salt, Oils & Packaged Staples
  { name: 'Aashirvaad Shudh Chakki Atta 5kg', brand: 'Aashirvaad', unit: 'pkt', category: 'Staples' },
  { name: 'Aashirvaad Shudh Chakki Atta 1kg', brand: 'Aashirvaad', unit: 'pkt', category: 'Staples' },
  { name: 'Fortune Chakki Fresh Atta 5kg', brand: 'Fortune', unit: 'pkt', category: 'Staples' },
  { name: 'Tata Salt 1kg', brand: 'Tata', unit: 'pkt', category: 'Staples', barcode: '8904043901015' },
  { name: 'Tata Salt Lite 1kg', brand: 'Tata', unit: 'pkt', category: 'Staples' },
  { name: 'Aashirvaad Iodized Salt 1kg', brand: 'Aashirvaad', unit: 'pkt', category: 'Staples' },
  { name: 'Fortune Kachi Ghani Mustard Oil 1L', brand: 'Fortune', unit: 'pkt', category: 'Oils' },
  { name: 'Dhara Kachi Ghani Mustard Oil 1L', brand: 'Dhara', unit: 'pkt', category: 'Oils' },
  { name: 'Engine Mustard Oil 1L', brand: 'Engine', unit: 'pcs', category: 'Oils' },
  { name: 'Fortune Sunlite Refined Oil 1L', brand: 'Fortune', unit: 'pkt', category: 'Oils' },
  { name: 'Saffola Gold Oil 1L', brand: 'Saffola', unit: 'pkt', category: 'Oils' },
  { name: 'Emami Healthy & Tasty Soyabean Oil 1L', brand: 'Emami', unit: 'pkt', category: 'Oils' },
  { name: 'Amul Pure Ghee 500ml', brand: 'Amul', unit: 'pcs', category: 'Dairy' },
  { name: 'Patanjali Cow Ghee 500ml', brand: 'Patanjali', unit: 'pcs', category: 'Dairy' },

  // Dairy, Tea, Coffee & Beverages
  { name: 'Amul Taaza Milk 500ml', brand: 'Amul', unit: 'pkt', category: 'Dairy' },
  { name: 'Amul Gold Milk 500ml', brand: 'Amul', unit: 'pkt', category: 'Dairy' },
  { name: 'Amul Butter 100g', brand: 'Amul', unit: 'pkt', category: 'Dairy' },
  { name: 'Amul Cheese Slices 100g', brand: 'Amul', unit: 'pkt', category: 'Dairy' },
  { name: 'Amul Masti Dahi 400g', brand: 'Amul', unit: 'pcs', category: 'Dairy' },
  { name: 'Amul Kool Elaichi 180ml', brand: 'Amul', unit: 'pcs', category: 'Beverages' },
  { name: 'Tata Tea Gold 250g', brand: 'Tata Tea', unit: 'pkt', category: 'Beverages' },
  { name: 'Tata Tea Agni 250g', brand: 'Tata Tea', unit: 'pkt', category: 'Beverages' },
  { name: 'Brooke Bond Red Label 250g', brand: 'Brooke Bond', unit: 'pkt', category: 'Beverages' },
  { name: 'Brooke Bond Taaza Tea 250g', brand: 'Brooke Bond', unit: 'pkt', category: 'Beverages' },
  { name: 'Nescafe Classic Coffee 50g', brand: 'Nescafe', unit: 'pcs', category: 'Beverages' },
  { name: 'Bru Instant Coffee 50g', brand: 'Bru', unit: 'pkt', category: 'Beverages' },
  { name: 'Horlicks Classic Malt 500g', brand: 'Horlicks', unit: 'pcs', category: 'Beverages' },
  { name: 'Bournvita 500g', brand: 'Cadbury', unit: 'pcs', category: 'Beverages' },
  { name: 'Coca-Cola 750ml', brand: 'Coca-Cola', unit: 'pcs', category: 'Beverages' },
  { name: 'Sprite 750ml', brand: 'Sprite', unit: 'pcs', category: 'Beverages' },
  { name: 'Thums Up 750ml', brand: 'Thums Up', unit: 'pcs', category: 'Beverages' },
  { name: 'Maaza Mango Drink 600ml', brand: 'Maaza', unit: 'pcs', category: 'Beverages' },
  { name: 'Frooti Mango 200ml', brand: 'Frooti', unit: 'pkt', category: 'Beverages' },
  { name: 'Bisleri Mineral Water 1L', brand: 'Bisleri', unit: 'pcs', category: 'Beverages' },
  { name: 'Glucon-D Regular 500g', brand: 'Glucon-D', unit: 'pkt', category: 'Beverages' },
  { name: 'Rasna Fruit Fun', brand: 'Rasna', unit: 'pkt', category: 'Beverages' },

  // Spices, Noodles, Sauces & Packaged Foods
  { name: 'Sunrise Haldi Powder 100g', brand: 'Sunrise', unit: 'pkt', category: 'Spices' },
  { name: 'Sunrise Jeera Powder 100g', brand: 'Sunrise', unit: 'pkt', category: 'Spices' },
  { name: 'Sunrise Mirchi Powder 100g', brand: 'Sunrise', unit: 'pkt', category: 'Spices' },
  { name: 'Sunrise Garam Masala 50g', brand: 'Sunrise', unit: 'pkt', category: 'Spices' },
  { name: 'Everest Turmeric Powder 100g', brand: 'Everest', unit: 'pkt', category: 'Spices' },
  { name: 'Everest Kashmiri Lal Mirch 100g', brand: 'Everest', unit: 'pkt', category: 'Spices' },
  { name: 'Everest Garam Masala 50g', brand: 'Everest', unit: 'pkt', category: 'Spices' },
  { name: 'MDH Chicken Masala 100g', brand: 'MDH', unit: 'pkt', category: 'Spices' },
  { name: 'Cookme Posto Paste / Masala', brand: 'Cookme', unit: 'pkt', category: 'Spices' },
  { name: 'Maggi 2-Minute Noodles 70g', brand: 'Maggi', unit: 'pkt', category: 'Snacks' },
  { name: 'Maggi Masala-ae-Magic 6g', brand: 'Maggi', unit: 'pkt', category: 'Spices' },
  { name: 'Sunfeast YiPPee! Noodles 70g', brand: 'YiPPee', unit: 'pkt', category: 'Snacks' },
  { name: 'Kissan Fresh Tomato Ketchup 500g', brand: 'Kissan', unit: 'pcs', category: 'Condiments' },
  { name: 'Kissan Mixed Fruit Jam 500g', brand: 'Kissan', unit: 'pcs', category: 'Condiments' },
  { name: 'Dabur Honey 250g', brand: 'Dabur', unit: 'pcs', category: 'Condiments' },
  { name: 'Patanjali Honey 250g', brand: 'Patanjali', unit: 'pcs', category: 'Condiments' },

  // Biscuits, Snacks & Chocolates
  { name: 'Parle-G Gold Biscuits', brand: 'Parle', unit: 'pkt', category: 'Biscuits' },
  { name: 'Parle Monaco Classic', brand: 'Parle', unit: 'pkt', category: 'Biscuits' },
  { name: 'Parle Krackjack', brand: 'Parle', unit: 'pkt', category: 'Biscuits' },
  { name: 'Britannia Marie Gold', brand: 'Britannia', unit: 'pkt', category: 'Biscuits' },
  { name: 'Britannia Good Day Butter', brand: 'Britannia', unit: 'pkt', category: 'Biscuits' },
  { name: 'Britannia Good Day Cashew', brand: 'Britannia', unit: 'pkt', category: 'Biscuits' },
  { name: 'Britannia Bourbon', brand: 'Britannia', unit: 'pkt', category: 'Biscuits' },
  { name: 'Britannia Little Hearts', brand: 'Britannia', unit: 'pkt', category: 'Biscuits' },
  { name: 'Sunfeast Dark Fantasy Choco Fills', brand: 'Sunfeast', unit: 'pkt', category: 'Biscuits' },
  { name: 'Sunfeast Mom\'s Magic', brand: 'Sunfeast', unit: 'pkt', category: 'Biscuits' },
  { name: 'Cadbury Oreo Vanilla', brand: 'Oreo', unit: 'pkt', category: 'Biscuits' },
  { name: 'Lay\'s Classic Salted', brand: 'Lay\'s', unit: 'pkt', category: 'Snacks' },
  { name: 'Lay\'s India\'s Magic Masala', brand: 'Lay\'s', unit: 'pkt', category: 'Snacks' },
  { name: 'Kurkure Masala Munch', brand: 'Kurkure', unit: 'pkt', category: 'Snacks' },
  { name: 'Haldiram\'s Bhujia Sev', brand: 'Haldiram\'s', unit: 'pkt', category: 'Snacks' },
  { name: 'Haldiram\'s Aloo Bhujia', brand: 'Haldiram\'s', unit: 'pkt', category: 'Snacks' },
  { name: 'Chanachur (Jhal / Tok Misti)', brand: 'Local', unit: 'pkt', category: 'Snacks' },
  { name: 'Cadbury Dairy Milk 13g', brand: 'Cadbury', unit: 'pcs', category: 'Chocolates' },
  { name: 'Cadbury 5 Star', brand: 'Cadbury', unit: 'pcs', category: 'Chocolates' },
  { name: 'Nestle KitKat', brand: 'KitKat', unit: 'pcs', category: 'Chocolates' },
  { name: 'Nestle Munch', brand: 'Munch', unit: 'pcs', category: 'Chocolates' },
  { name: 'Slice Bread (Small)', brand: 'Local', unit: 'pkt', category: 'Bakery' },
  { name: 'Poultry Egg', brand: 'Fresh', unit: 'pcs', category: 'Dairy' },

  // Personal Care, Soap, Shampoo, Toothpaste, Mamaearth
  { name: 'Lifebuoy Total 10 Soap', brand: 'Lifebuoy', unit: 'pcs', category: 'Personal Care' },
  { name: 'Lux Soft Glow Soap', brand: 'Lux', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dettol Original Soap', brand: 'Dettol', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dettol Antiseptic Liquid 100ml', brand: 'Dettol', unit: 'pcs', category: 'Personal Care' },
  { name: 'Savlon Antiseptic Liquid 100ml', brand: 'Savlon', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dove Cream Beauty Bar', brand: 'Dove', unit: 'pcs', category: 'Personal Care' },
  { name: 'Pears Pure & Gentle Soap', brand: 'Pears', unit: 'pcs', category: 'Personal Care' },
  { name: 'Santoor Sandal & Turmeric Soap', brand: 'Santoor', unit: 'pcs', category: 'Personal Care' },
  { name: 'BoroPlus Antiseptic Cream 40ml', brand: 'BoroPlus', unit: 'pcs', category: 'Personal Care' },
  { name: 'Colgate Dental Cream 100g', brand: 'Colgate', unit: 'pcs', category: 'Personal Care' },
  { name: 'Colgate MaxFresh 150g', brand: 'Colgate', unit: 'pcs', category: 'Personal Care' },
  { name: 'Pepsodent Germicheck 150g', brand: 'Pepsodent', unit: 'pcs', category: 'Personal Care' },
  { name: 'Closeup Red Hot 150g', brand: 'Closeup', unit: 'pcs', category: 'Personal Care' },
  { name: 'Patanjali Dant Kanti 100g', brand: 'Patanjali', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dabur Red Toothpaste 100g', brand: 'Dabur', unit: 'pcs', category: 'Personal Care' },
  { name: 'Clinic Plus Strong & Long Shampoo', brand: 'Clinic Plus', unit: 'pcs', category: 'Personal Care' },
  { name: 'Sunsilk Black Shine Shampoo', brand: 'Sunsilk', unit: 'pcs', category: 'Personal Care' },
  { name: 'Head & Shoulders Cool Menthol', brand: 'Head & Shoulders', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dove Hair Fall Rescue Shampoo', brand: 'Dove', unit: 'pcs', category: 'Personal Care' },
  { name: 'Mamaearth Onion Hair Oil 150ml', brand: 'Mamaearth', unit: 'pcs', category: 'Personal Care' },
  { name: 'Mamaearth Onion Shampoo 250ml', brand: 'Mamaearth', unit: 'pcs', category: 'Personal Care' },
  { name: 'Mamaearth Ubtan Face Wash 100ml', brand: 'Mamaearth', unit: 'pcs', category: 'Personal Care' },
  { name: 'Mamaearth Vitamin C Face Wash 100ml', brand: 'Mamaearth', unit: 'pcs', category: 'Personal Care' },
  { name: 'Mamaearth Tea Tree Face Wash 100ml', brand: 'Mamaearth', unit: 'pcs', category: 'Personal Care' },
  { name: 'Parachute Coconut Oil 200ml', brand: 'Parachute', unit: 'pcs', category: 'Personal Care' },
  { name: 'Nihar Shanti Amla Hair Oil 190ml', brand: 'Nihar', unit: 'pcs', category: 'Personal Care' },
  { name: 'Dabur Amla Hair Oil 200ml', brand: 'Dabur', unit: 'pcs', category: 'Personal Care' },
  { name: 'Navratna Cool Hair Oil 200ml', brand: 'Navratna', unit: 'pcs', category: 'Personal Care' },
  { name: 'Vaseline Petroleum Jelly 50g', brand: 'Vaseline', unit: 'pcs', category: 'Personal Care' },
  { name: 'Ponds Dreamflower Talcum Powder 100g', brand: 'Ponds', unit: 'pcs', category: 'Personal Care' },
  { name: 'Nivea Soft Light Moisturizer 100ml', brand: 'Nivea', unit: 'pcs', category: 'Personal Care' },

  // Home Care, Laundry, Cleaning & Hygiene
  { name: 'Surf Excel Easy Wash 1kg', brand: 'Surf Excel', unit: 'pkt', category: 'Home Care' },
  { name: 'Surf Excel Quick Wash 500g', brand: 'Surf Excel', unit: 'pkt', category: 'Home Care' },
  { name: 'Tide Plus Jasmine & Rose 1kg', brand: 'Tide', unit: 'pkt', category: 'Home Care' },
  { name: 'Wheel Active Lemon Detergent 1kg', brand: 'Wheel', unit: 'pkt', category: 'Home Care' },
  { name: 'Rin Detergent Bar 250g', brand: 'Rin', unit: 'pcs', category: 'Home Care' },
  { name: 'Ghadi Detergent Powder 1kg', brand: 'Ghadi', unit: 'pkt', category: 'Home Care' },
  { name: 'Vim Dishwash Bar 200g', brand: 'Vim', unit: 'pcs', category: 'Home Care' },
  { name: 'Vim Dishwash Liquid Gel 250ml', brand: 'Vim', unit: 'pcs', category: 'Home Care' },
  { name: 'Harpic Power Plus 500ml', brand: 'Harpic', unit: 'pcs', category: 'Home Care' },
  { name: 'Lizol Disinfectant Floor Cleaner 500ml', brand: 'Lizol', unit: 'pcs', category: 'Home Care' },
  { name: 'Colin Glass Cleaner 500ml', brand: 'Colin', unit: 'pcs', category: 'Home Care' },
  { name: 'Good Knight Gold Flash Refill', brand: 'Good Knight', unit: 'pcs', category: 'Home Care' },
  { name: 'Mortein Mosquito Coil', brand: 'Mortein', unit: 'pkt', category: 'Home Care' },
  { name: 'Odonil Air Freshener Block', brand: 'Odonil', unit: 'pcs', category: 'Home Care' },
  { name: 'Comfort Fabric Conditioner 220ml', brand: 'Comfort', unit: 'pcs', category: 'Home Care' },
  { name: 'Whisper Ultra Clean Pads', brand: 'Whisper', unit: 'pkt', category: 'Hygiene' },
  { name: 'Stayfree Secure Cottony Pads', brand: 'Stayfree', unit: 'pkt', category: 'Hygiene' },
  { name: 'Pampers Baby Diapers', brand: 'Pampers', unit: 'pkt', category: 'Hygiene' },
];

/**
 * Search the offline starter catalog by substring tokens, prioritizing prefix matches.
 */
export function searchStarterCatalog(query, limit = 10) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);

  const scored = [];
  for (const item of STARTER_MASTER_PRODUCTS) {
    const haystack = `${item.name} ${item.brand || ''} ${item.category || ''}`.toLowerCase();
    if (!tokens.every((tok) => haystack.includes(tok))) continue;

    const startsWithQuery = item.name.toLowerCase().startsWith(q) ? 0 : 1;
    scored.push({ ...item, source: 'starter_catalog', _rank: startsWithQuery });
  }

  scored.sort((a, b) => a._rank - b._rank || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map(({ _rank, ...rest }) => rest);
}
