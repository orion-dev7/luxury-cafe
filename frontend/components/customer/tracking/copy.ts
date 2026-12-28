import type { OrderType, PublicOrder } from "@/types";

export type Triple = readonly [string, string, string];

export type NextStepTone = "neutral" | "info" | "warning" | "success" | "danger";

export type NextStepIcon =
  | "clock"
  | "refresh"
  | "alert"
  | "x"
  | "check"
  | "chef"
  | "bell"
  | "truck"
  | "done";

export interface NextStepCopy {
  tone: NextStepTone;
  icon: NextStepIcon;
  title: Triple;
  body: Triple;
}

/**
 * Plain-language "what happens next" copy for every order / payment state.
 * Written as explicit English / Amharic / Afaan Oromoo triples.
 */
export function nextStepFor(order: PublicOrder): NextStepCopy {
  const type: OrderType = order.orderType;

  if (
    order.cancelRequestedAt &&
    (order.status === "AWAITING_PAYMENT" || order.status === "PAID")
  ) {
    return {
      tone: "warning",
      icon: "clock",
      title: [
        "Cancellation requested",
        "ስረዛ ተጠይቋል",
        "Haquun gaafatameera",
      ],
      body: [
        "The branch is reviewing your request to cancel this order. It is not cancelled until they confirm — this page will update automatically.",
        "ቅርንጫፉ ይህን ትዕዛዝ ስለማሰረዝ ያቀረቡትን ጥያቄ በመመርመር ላይ ነው። እስኪያረጋግጥ ድረስ አልተሰረዘም — ይህ ገጽ በራሱ ይታደሳል።",
        "Dameen gaaffii ajaja kana haquuf dhiyeessitan gamaggamaa jira. Yeroo mirkaneessu qofa haqama — fuulli kun ofumaan ni haaroma.",
      ],
    };
  }

  if (order.status === "AWAITING_PAYMENT") {
    switch (order.paymentStatus) {
      case "SUBMITTED":
      case "VERIFYING":
        return {
          tone: "info",
          icon: "refresh",
          title: [
            "Checking your payment",
            "ክፍያዎን በማረጋገጥ ላይ",
            "Kaffaltii kee mirkaneessaa jira",
          ],
          body: [
            "We received your transaction reference and are checking it automatically. This page updates by itself — there is no need to resubmit.",
            "የግብይት ማጣቀሻዎን ተቀብለናል፣ በራስ-ሰር በመመርመር ላይ ነን። ይህ ገጽ በራሱ ይታደሳል — እንደገና ማስገባት አያስፈልግም።",
            "Wabii daldalaa kee fudhannee ofumaan mirkaneessaa jirra. Fuulli kun ofumaan haaroma — irra deebi'ii galchuu hin barbaachisu.",
          ],
        };
      case "NEEDS_REVIEW":
        return {
          tone: "warning",
          icon: "clock",
          title: [
            "Payment under review",
            "ክፍያ በመመርመር ላይ",
            "Kaffaltiin gamaggama keessa jira",
          ],
          body: [
            "The branch is reviewing your transfer manually. Nothing else is needed from you right now — the kitchen starts as soon as it is approved.",
            "ቅርንጫፉ ክፍያዎን በእጅ በመመርመር ላይ ነው። አሁን ከእርስዎ ምንም ተጨማሪ እርምጃ አያስፈልግም — ከተፈቀደ በኋላ ወዲያውኑ ኩሽና ይጀምራል።",
            "Dameen kaffaltii kee harkaan gamaggamaa jira. Yeroo ammaa si irraa tarkaanfii biraa hin barbaachisu — erga mirkanaa'e battaluma kushinaan jalqaba.",
          ],
        };
      case "NEEDS_PROOF":
        return {
          tone: "warning",
          icon: "alert",
          title: [
            "New proof needed",
            "አዲስ ማስረጃ ያስፈልጋል",
            "Ragaa haaraa barbaachisa",
          ],
          body: [
            "The branch could not confirm your payment from the details submitted. Check their note and submit the correct transaction reference below.",
            "ቅርንጫፉ ከተላከው መረጃ ክፍያዎን ማረጋገጥ አልቻለም። ማስታወሻውን ያንብቡና ትክክለኛውን የግብይት ማጣቀሻ ከዚህ በታች ያስገቡ።",
            "Dameen odeeffannoo ergame irraa kaffaltii kee mirkaneessuu hin dandeenye. Yaadannoo isaa dubbisiitii wabii daldalaa sirrii jalaa galchi.",
          ],
        };
      case "FAILED":
        return {
          tone: "danger",
          icon: "x",
          title: [
            "Payment could not be verified",
            "ክፍያው ሊረጋገጥ አልቻለም",
            "Kaffaltiin hin mirkaneeffamne",
          ],
          body: [
            "Check the transaction reference on your receipt and submit it again, or transfer the exact total and submit a new reference.",
            "በደረሰኝዎ ላይ ያለውን የግብይት ማጣቀሻ ያረጋግጡና እንደገና ያስገቡ፣ ወይም ትክክለኛውን መጠን አስተላልፈው አዲስ ማጣቀሻ ያስገቡ።",
            "Wabii daldalaa nagahee kee irra jiru ilaaliitii irra deebi'ii galchi, ykn hangii sirrii dabarsiitii wabii haaraa galchi.",
          ],
        };
      case "PAID":
        return {
          tone: "success",
          icon: "check",
          title: [
            "Payment confirmed",
            "ክፍያ ተረጋግጧል",
            "Kaffaltiin mirkaneeffameera",
          ],
          body: [
            "Your payment is verified and your order is with the kitchen.",
            "ክፍያዎ ተረጋግጧል እና ትዕዛዝዎ ወደ ኩሽና ተልኳል።",
            "Kaffaltiin kee mirkaneeffameera fi ajajni kee kushinaa waliin jira.",
          ],
        };
      case "REFUNDED":
        return {
          tone: "neutral",
          icon: "clock",
          title: [
            "Payment refunded",
            "ክፍያ ተመላሽ ሆኗል",
            "Kaffaltiin deebi'eera",
          ],
          body: [
            "The branch marked your payment as refunded. Contact the branch if you have questions.",
            "ቅርንጫፉ ክፍያዎን እንደተመላሽ ምልክት አድርጓል። ጥያቄ ካለዎት ቅርንጫፉን ያገናኙ።",
            "Dameen kaffaltii kee deebi'eera jedhamee mallattoo godheera. Gaaffii yoo qabaatte damee qunnami.",
          ],
        };
      default:
        return {
          tone: "warning",
          icon: "clock",
          title: [
            "Complete your payment",
            "ክፍያዎን ያጠናቅቁ",
            "Kaffaltii kee xumuri",
          ],
          body: [
            "Your order is reserved but has not been sent to the kitchen yet. Transfer the exact total and submit your transaction reference below — the kitchen starts only after payment is verified.",
            "ትዕዛዝዎ ተይዟል ግን ወደ ኩሽና አልተላከም። ትክክለኛውን ጠቅላላ ያስተላልፉና የግብይት ማጣቀሻዎን ከዚህ በታች ያስገቡ — ክፍያው ከተረጋገጠ በኋላ ብቻ ኩሽና ይጀምራል።",
            "Ajajni kee qabameera garuu amma hin kushinaatti ergamne. Hangii sirrii dabarsiitii wabii daldalaa kee jala galchi — kushinaan kaffaltiin mirkanaa'e booda qofa jalqaba.",
          ],
        };
    }
  }

  switch (order.status) {
    case "PAID":
      return {
        tone: "info",
        icon: "check",
        title: [
          "Payment confirmed — kitchen is next",
          "ክፍያ ተረጋግጧል — ቀጣዩ ኩሽና ነው",
          "Kaffaltiin mirkaneeffameera — itti aanu kushinaa",
        ],
        body: [
          "The kitchen has your order and will start preparing shortly. Keep this page open — it updates automatically.",
          "ኩሽና ትዕዛዝዎን ተቀብሏል እና በቅርቡ ማዘጋጀት ይጀምራል። ይህን ገጽ ክፍት ያድርጉ — በራሱ ይታደሳል።",
          "Kushinaan ajaja kee fudhatteera fi dhiyootti qopheessuu jalqaba. Fuula kana bani — ofumaan ni haaroma.",
        ],
      };
    case "PREPARING": {
      const body: Triple =
        type === "DINE_IN"
          ? [
              "We'll bring your order to your table as soon as it's ready.",
              "ትዕዛዝዎ ዝግጁ ሲሆን ወደ ጠረጴዛዎ እናመጣለን።",
              "Ajajni kee yeroo qophaa'u battaluma minjaa keetti ni fida.",
            ]
          : type === "PICKUP"
            ? [
                "We'll let you know here when it is ready to collect at the counter.",
                "ከቆጣሪው ለመውሰድ ሲዘጋጅ እዚህ እናሳውቅዎታለን።",
                "Yeroo kawaa irraa fudhachuuf qophaa'u asitti sitti beeksisna.",
              ]
            : [
                "We'll hand your order to the rider as soon as it's ready.",
                "ትዕዛዝዎ ዝግጁ ሲሆን ለማድረሻ ሰራተኛው እንሰጣለን።",
                "Ajajni kee yeroo qophaa'u battaluma nama geessuuf ni kennina.",
              ];
      return {
        tone: "warning",
        icon: "chef",
        title: [
          "Your order is being prepared",
          "ትዕዛዝዎ በዝግጅት ላይ ነው",
          "Ajajni kee qophaa'aa jira",
        ],
        body,
      };
    }
    case "READY": {
      if (type === "DELIVERY") {
        return {
          tone: "success",
          icon: "bell",
          title: [
            "Ready — waiting for a rider",
            "ዝግጁ ነው — ማድረሻ ሰራተኛ በመጠበቅ ላይ",
            "Qophaa'eera — nama geessuu eegaa jira",
          ],
          body: [
            "Your order is packed and waiting for a rider to pick it up.",
            "ትዕዛዝዎ ተዘጋጅቶ ማድረሻ ሰራተኛ እንዲወስደው በመጠበቅ ላይ ነው።",
            "Ajajni kee pakka'eera, namni geessu akka fudhatu eegaa jira.",
          ],
        };
      }
      if (type === "PICKUP") {
        return {
          tone: "success",
          icon: "bell",
          title: [
            "Ready for pickup",
            "ለመውሰድ ዝግጁ ነው",
            "Fudhachuuf qophaa'eera",
          ],
          body: [
            "Your order is ready. Show your order number to staff at the counter to collect it.",
            "ትዕዛዝዎ ዝግጁ ነው። በቆጣሪው ላይ ያለውን ሰራተኛ የትዕዛዝ ቁጥርዎን አሳይተው ይውሰዱ።",
            "Ajajni kee qophaa'eera. Lakkoofsa ajajaa kee hojjetaa kawaa irra jiruuf agarsiisiitii fudhadhu.",
          ],
        };
      }
      return {
        tone: "success",
        icon: "bell",
        title: [
          "Ready — coming to your table",
          "ዝግጁ ነው — ወደ ጠረጴዛዎ በመምጣት ላይ",
          "Qophaa'eera — gara minjaa keetti dhufaa jira",
        ],
        body: [
          "Your order is ready and on its way to your table.",
          "ትዕዛዝዎ ዝግጁ ሆኖ ወደ ጠረጴዛዎ በመምጣት ላይ ነው።",
          "Ajajni kee qophaa'eera, gara minjaa keetti dhufaa jira.",
        ],
      };
    }
    case "OUT_FOR_DELIVERY":
      return {
        tone: "info",
        icon: "truck",
        title: [
          "On the way to you",
          "ወደ እርስዎ በመምጣት ላይ ነው",
          "Gara keessanii deemaa jira",
        ],
        body: [
          "Your rider is heading to your delivery address. They will call you on arrival.",
          "ማድረሻ ሰራተኛው ወደ አድራሻዎ በመምጣት ላይ ነው። ሲደርሱ ይደውሉልዎታል።",
          "Namni geessu gara teessoo keessanii deddeebi'aa jira. Yeroo ga'u ni bilbilu.",
        ],
      };
    case "COMPLETED":
      return {
        tone: "success",
        icon: "done",
        title: [
          "Completed — enjoy!",
          "ተጠናቅቋል — በደስታ ይጠቀሙ!",
          "Xumurameera — gammachuudhaan fayyadami!",
        ],
        body: [
          "Thank you for ordering with us. We would love to welcome you again.",
          "በእኛ ስለአዘዙ እናመሰግናለን። እንደገና ልናስተናግድዎ እንወዳለን።",
          "Nu irraa waan ajajsiteef galatoomi. Ammas isin simachuu barbaadna.",
        ],
      };
    case "CANCELLED":
      return {
        tone: "danger",
        icon: "x",
        title: [
          "This order was cancelled",
          "ይህ ትዕዛዝ ተሰርዟል",
          "Ajajni kun haqameera",
        ],
        body: [
          "This order is no longer active. If you were charged, the branch will arrange a refund — contact the branch for details.",
          "ይህ ትዕዛዝ ከእንግዲህ ንቁ አይደለም። ክፍያ ከተከፈለ ቅርንጫፉ ተመላሽ ያደርጋል — ዝርዝሩን ለማወቅ ቅርንጫፉን ያገናኙ።",
          "Ajajni kun amma hojii irra hin jiru. Yoo kaffaltiin fudhatame dameen deebisa — bal'inaaf damee qunnami.",
        ],
      };
    case "EXPIRED":
    default:
      return {
        tone: "warning",
        icon: "clock",
        title: [
          "This order expired",
          "ይህ ትዕዛዝ ጊዜው አልፏል",
          "Ajajni kun yeroon darbeera",
        ],
        body: [
          "The payment window closed before a transfer was confirmed. Place a new order, or submit a late reference below if you already paid.",
          "ዝውውሩ ከመረጋገጡ በፊት የክፍያ ጊዜው አልፏል። አዲስ ትዕዛዝ ያስቀምጡ፣ ወይም ክፍያ ልከው ከሆነ ከዚህ በታች የዘገየ ማጣቀሻ ያስገቡ።",
          "Dabarsi osoo hin mirkaneeffamin yeroon kaffaltii cufameera. Ajaja haaraa kenni, ykn yoo kaffaltii ergite wabii barfame jalaa galchi.",
        ],
      };
  }
}

/**
 * Turn raw Verify.ET / backend reasons into plain, trilingual guidance.
 * Unknown reasons fall back to the raw text (e.g. an admin's review note).
 */
export function localizePaymentReason(
  reason: string | undefined | null,
  tr: (value: Triple) => string,
): string | null {
  if (!reason) return null;
  const value = reason.toLowerCase();

  if (value.includes("underpayment")) {
    return tr([
      "The amount transferred is less than the order total. Send the remaining balance or contact the branch.",
      "የተላለፈው መጠን ከትዕዛዙ ጠቅላላ ያነሰ ነው። ቀሪውን ይላኩ ወይም ቅርንጫፉን ያገናኙ።",
      "Hangii dabarfame waliigala ajajaa gadi aanaa dha. Hafeessa ergi ykn damee qunnami.",
    ]);
  }
  if (value.includes("currency mismatch")) {
    return tr([
      "The receipt currency is not ETB. Only ETB payments can be verified automatically.",
      "የደረሰኙ ገንዘብ ብር (ETB) አይደለም። በራስ-ሰር የሚረጋገጡት የብር ክፍያዎች ብቻ ናቸው።",
      "Maallaqni nagahee ETB miti. Kaffaltiiwwan ETB qofa ofumaan mirkanaa'u.",
    ]);
  }
  if (value.includes("not found")) {
    return tr([
      "The bank or wallet did not find a transaction with this reference. Check the reference on your receipt and submit it again.",
      "ባንኩ ወይም ዋሌቱ በዚህ ማጣቀሻ ግብይት አላገኘም። በደረሰኝዎ ያለውን ማጣቀሻ ያረጋግጡና እንደገና ያስገቡ።",
      "Baankiin ykn walletiin daldala wabii kanaan hin argne. Wabii nagahee kee irra jiru ilaaliitii irra deebi'ii galchi.",
    ]);
  }
  if (
    value.includes("settlement account") ||
    value.includes("account match") ||
    value.includes("receiving account") ||
    value.includes("which account received")
  ) {
    return tr([
      "We could not confirm that the payment reached the branch's receiving account. The branch will check it manually.",
      "ክፍያው ወደ ቅርንጫፉ መቀበያ አካውንት መድረሱን ማረጋገጥ አልቻልንም። ቅርንጫፉ በእጅ ይመረምረዋል።",
      "Kaffaltiin gara herrega fudhattoo damee ga'uu isaa mirkaneessuu hin dandeenye. Dameen harkaan ni gamaggama.",
    ]);
  }
  if (value.includes("valid payment amount")) {
    return tr([
      "The receipt does not show a valid payment amount. The branch will check it manually.",
      "ደረሰኙ ትክክለኛ የክፍያ መጠን አያሳይም። ቅርንጫፉ በእጅ ይመረምረዋል።",
      "Nagaheen hangii kaffaltii sirrii hin agarsisu. Dameen harkaan ni gamaggama.",
    ]);
  }
  if (value.includes("after the order had already expired")) {
    return tr([
      "This payment was sent after the order expired, so the branch must review it manually. Do not send another payment.",
      "ይህ ክፍያ ትዕዛዙ ጊዜው ካለፈ በኋላ የተላከ ስለሆነ ቅርንጫፉ በእጅ መመርመር አለበት። ሌላ ክፍያ አይላኩ።",
      "Kaffaltiin kun ajajni yeroon darre booda ergameera, kanaaf dameen harkaan gamaggamuu qaba. Kaffaltii biraa hin ergin.",
    ]);
  }
  if (
    value.includes("insufficient credits") ||
    value.includes("rate limiting") ||
    value.includes("unavailable") ||
    value.includes("could not match") ||
    value.includes("automatic verification failed")
  ) {
    return tr([
      "Automatic verification is unavailable right now, so the branch will review your payment manually.",
      "አሁን በራስ-ሰር ማረጋገጥ አይገኝም፣ ስለዚህ ቅርንጫፉ ክፍያዎን በእጅ ይመረምራል።",
      "Yeroo ammaa mirkaneessi ofumaa hin argamu, kanaaf dameen kaffaltii kee harkaan ni gamaggama.",
    ]);
  }
  if (value.includes("still processing")) {
    return tr([
      "The bank is still processing this transaction. This page will update automatically.",
      "ባንኩ ግብይቱን አሁንም በማስኬድ ላይ ነው። ይህ ገጽ በራሱ ይታደሳል።",
      "Baankiin daldala kana amma illee hojjechaa jira. Fuulli kun ofumaan ni haaroma.",
    ]);
  }
  return reason;
}
