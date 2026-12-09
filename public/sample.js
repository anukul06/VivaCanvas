export function seasons(hi) {
  const pick = (a, b) => (hi ? b : a);
  return {
    mode: "answer",
    answer: pick(
      "Seasons change because Earth’s axis is tilted. As Earth orbits the Sun, the hemisphere tilted toward it gets more direct sunlight and longer days.",
      "पृथ्वी की धुरी झुकी है। सूर्य की परिक्रमा करते समय जो गोलार्ध सूर्य की ओर झुका होता है, वहाँ धूप अधिक सीधी पड़ती है और दिन लंबे होते हैं।",
    ),
    steps: hi
      ? [
          "धुरी वह काल्पनिक रेखा है जिसके चारों ओर पृथ्वी घूमती है।",
          "परिक्रमा में धुरी लगभग एक ही दिशा में झुकी रहती है।",
          "छह महीने बाद दूसरा गोलार्ध सूर्य की ओर झुका होता है।",
        ]
      : [
          "The axis is the imaginary line Earth spins around.",
          "Earth’s axis points in nearly the same direction throughout its orbit.",
          "Half an orbit later, the opposite hemisphere tilts toward the Sun.",
        ],
    knowledge: "",
    example: pick(
      "In June, India has longer days while Australia has shorter days.",
      "जून में भारत में दिन लंबे और ऑस्ट्रेलिया में छोटे होते हैं।",
    ),
    refs: [],
    choices: [],
    clarification: "",
    visual: {
      kind: "orbit",
      title: pick(
        "Sunlight at opposite points in the orbit",
        "कक्षा के दो विपरीत स्थानों पर धूप",
      ),
      columns: hi
        ? ["स्थिति", "अधिक सीधी धूप"]
        : ["Position", "More direct sunlight"],
      rows: hi
        ? [
            ["जून", "उत्तरी गोलार्ध"],
            ["दिसंबर", "दक्षिणी गोलार्ध"],
          ]
        : [
            ["June", "Northern hemisphere"],
            ["December", "Southern hemisphere"],
          ],
      description: pick(
        "The Sun is between the two Earth positions. Both north poles point up and right. On the left in June, the north pole leans toward the Sun. On the right in December it leans away, so the southern hemisphere receives more direct light.",
        "सूर्य दोनों स्थितियों के बीच है। दोनों जगह उत्तरी ध्रुव ऊपर और दाईं ओर है। बाईं ओर जून में उत्तरी ध्रुव सूर्य की ओर झुका है। दाईं ओर दिसंबर में यह सूर्य से दूर है, इसलिए दक्षिणी गोलार्ध पर अधिक सीधी धूप पड़ती है।",
      ),
    },
  };
}
