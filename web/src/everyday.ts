export type Language = "en" | "hi";
type Line = readonly [english: string, hindi: string];
type Scene = {
  id: string; name: string; goal: string; listener: string;
  openings: Line[]; example: Line; responses: Line[];
};

export const scenes: Scene[] = [
  {
    id: "family", name: "At home", goal: "Make evening plans with someone you love.", listener: "Family member",
    openings: [
      ["Could we have dinner together tonight?", "क्या हम आज रात साथ खाना खा सकते हैं?"],
      ["I missed you today. How was your day?", "आज तुम्हारी याद आई। तुम्हारा दिन कैसा रहा?"],
    ],
    example: ["I'd love to. What would you like to do this evening?", "ज़रूर। आज शाम तुम्हारा क्या करने का मन है?"],
    responses: [
      ["Let's cook together and eat at home.", "चलो साथ खाना बनाएं और घर पर खाएं।"],
      ["Can we sit on the balcony and talk?", "क्या हम बालकनी में बैठकर बात कर सकते हैं?"],
    ],
  },
  {
    id: "shopping", name: "At the mall", goal: "Find a shirt that fits and decide whether to buy it.", listener: "Shop assistant",
    openings: [
      ["Do you have this shirt in a larger size?", "क्या यह कमीज़ एक साइज़ बड़ी मिलेगी?"],
      ["May I try this on?", "क्या मैं इसे पहनकर देख सकता हूँ?"],
    ],
    example: ["Yes. Would you like to try it on first?", "जी। क्या आप पहले पहनकर देखना चाहेंगे?"],
    responses: [
      ["Yes please. Where is the fitting room?", "जी हाँ। ट्रायल रूम कहाँ है?"],
      ["Thank you. I'll leave it for today.", "शुक्रिया। आज मुझे यह नहीं चाहिए।"],
    ],
  },
  {
    id: "travel", name: "On the move", goal: "Check a bus route and ask for help at your stop.", listener: "Bus conductor",
    openings: [
      ["Does this bus go to the railway station?", "क्या यह बस रेलवे स्टेशन जाती है?"],
      ["Where can I catch the bus to the station?", "स्टेशन जाने वाली बस कहाँ मिलेगी?"],
    ],
    example: ["This bus stops near the station. Where do you need to get off?", "यह बस स्टेशन के पास रुकती है। आपको कहाँ उतरना है?"],
    responses: [
      ["Please tell me when we reach the station.", "स्टेशन आने पर कृपया मुझे बता दीजिए।"],
      ["I need the stop by the main entrance.", "मुझे मुख्य द्वार के पास वाले स्टॉप पर उतरना है।"],
    ],
  },
];

export function wording(line: Line, language: Language) {
  return line[language === "hi" ? 1 : 0];
}
