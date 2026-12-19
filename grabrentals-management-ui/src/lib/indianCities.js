export const INDIAN_STATES_CITIES = {
  "Karnataka": ["Bangalore", "Mysore", "Mangalore", "Hubli", "Belgaum", "Gulbarga", "Davanagere", "Bellary", "Shimoga", "Tumkur", "Udupi", "Hassan", "Chikkamagaluru", "Coorg", "Hampi"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Trichy", "Salem", "Tirunelveli", "Erode", "Vellore", "Thoothukudi", "Dindigul", "Thanjavur", "Tiruppur", "Kanyakumari", "Ooty", "Kodaikanal", "Hosur", "Rameswaram", "Nagercoil", "Karur", "Kumbakonam"],
  "Kerala": ["Kochi", "Thiruvananthapuram", "Kozhikode", "Thrissur", "Kollam", "Alappuzha", "Kannur", "Kottayam", "Palakkad", "Munnar", "Wayanad"],
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati", "Nellore", "Kurnool", "Rajahmundry", "Kakinada", "Anantapur", "Kadapa"],
  "Telangana": ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Khammam", "Secunderabad"],
  "Puducherry": ["Puducherry", "Karaikal"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad", "Solapur", "Kolhapur", "Thane", "Navi Mumbai", "Lonavala", "Mahabaleshwar", "Shirdi"],
  "Goa": ["Panaji", "Margao", "Vasco da Gama", "Mapusa", "Calangute"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar", "Jamnagar", "Gandhinagar", "Dwarka", "Somnath"],
  "Rajasthan": ["Jaipur", "Udaipur", "Jodhpur", "Kota", "Ajmer", "Bikaner", "Jaisalmer", "Pushkar", "Mount Abu"],
  "Delhi": ["Delhi", "New Delhi"],
  "Haryana": ["Gurgaon", "Faridabad", "Panipat", "Ambala", "Karnal", "Chandigarh"],
  "Uttar Pradesh": ["Lucknow", "Noida", "Ghaziabad", "Agra", "Varanasi", "Kanpur", "Prayagraj", "Mathura", "Ayodhya"],
  "West Bengal": ["Kolkata", "Siliguri", "Durgapur", "Darjeeling", "Howrah"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain"],
  "Punjab": ["Chandigarh", "Ludhiana", "Amritsar", "Jalandhar", "Patiala"],
  "Himachal Pradesh": ["Shimla", "Manali", "Dharamshala", "Kullu", "Dalhousie"],
  "Uttarakhand": ["Dehradun", "Haridabad", "Haridwar", "Rishikesh", "Nainital", "Mussoorie"],
  "Odisha": ["Bhubaneswar", "Cuttack", "Puri", "Rourkela"],
  "Bihar": ["Patna", "Gaya", "Bodh Gaya", "Muzaffarpur"],
};

export const INDIAN_STATES = Object.keys(INDIAN_STATES_CITIES);

export const ALL_INDIAN_CITIES = Array.from(
  new Set(Object.values(INDIAN_STATES_CITIES).flat())
).sort((a, b) => a.localeCompare(b));

export const CITY_TO_STATE = Object.entries(INDIAN_STATES_CITIES).reduce((acc, [state, cities]) => {
  cities.forEach((city) => {
    if (!acc[city.toLowerCase()]) {
      acc[city.toLowerCase()] = state;
    }
  });
  return acc;
}, {});
