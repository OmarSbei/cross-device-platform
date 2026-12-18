import type { Lang } from "./i18n";

interface GameText {
  tagline: string;
  description: string;
}

/** Arabic taglines and descriptions for each game in the catalog. */
const ar: Record<string, GameText> = {
  "trivia-battle": {
    tagline: "ثمانية أسئلة. فائز واحد.",
    description:
      "مسابقة سريعة لعدة لاعبين. يجيب الجميع على هواتفهم بينما تعرض الشاشة المشتركة السؤال والمؤقت ولوحة النتائج المباشرة.",
  },
  "quick-guess": {
    tagline: "عيونك على الشاشة. إجاباتك على هاتفك.",
    description:
      "يبقى السؤال على الشاشة المشتركة. يجيب الجميع بهدوء على هواتفهم. عند انتهاء العد التنازلي يرى اللاعبون الصحيحون أسماءهم على الشاشة الكبيرة كفائزين.",
  },
  "wolves-classic": {
    tagline: "لا تثق بأحد بعد حلول الظلام.",
    description:
      "لعبة استنتاج اجتماعي لشاشة مشتركة وهواتف خاصة. بعض اللاعبين ذئاب مستذئبة سراً، وعلى القرية أن تجدهم، وكل ليلة تجلب خسارة جديدة.",
  },
  "draw-and-guess": {
    tagline: "ارسم. واصرخ.",
    description:
      "يرسم لاعب واحد على هاتفه بينما يظهر الرسم على الشاشة المشتركة ويخمّن الباقون.",
  },
  "word-rush": {
    tagline: "فكّر بسرعة، واكتب أسرع.",
    description:
      "تعرض الشاشة فئة. يتسابق اللاعبون لإرسال أكبر عدد ممكن من الكلمات الصحيحة قبل انتهاء الوقت.",
  },
  "who-am-i": {
    tagline: "اسأل. خمّن. افز.",
    description:
      "يحمل كل هاتف هوية سرية. اطرح أسئلة بنعم أو لا واكتشف من أنت.",
  },
  "quick-reaction": {
    tagline: "اضغط عندما يتحول الضوء.",
    description:
      "معركة ردّ فعل لما يصل إلى اثني عشر هاتفاً. الضغط المبكر يخسر، والضغط السريع يفوز.",
  },
  "memory-challenge": {
    tagline: "احفظ النمط.",
    description:
      "شاهد النمط على الشاشة الكبيرة ثم كرره على هاتفك. يطول التسلسل في كل جولة.",
  },
  "logic-battle": {
    tagline: "السرعة تلتقي بالاستنتاج.",
    description:
      "ألغاز منطقية وجهاً لوجه مع مؤقت مشترك ولوحة نتائج مباشرة.",
  },
  "charades-showdown": {
    tagline: "مثّل قبل انتهاء الوقت.",
    description:
      "يمثّل الفريقان كلمات وعبارات على هواتفهم بينما تحزر الغرفة. جولات سريعة وضحك كثير.",
  },
  "pictionary-rush": {
    tagline: "ارسم بسرعة، وخمّن أسرع.",
    description:
      "راسم واحد وكثير من المخمّنين ومؤقت يتقلص. كلمة جديدة في كل جولة.",
  },
  "codenames-live": {
    tagline: "كلمة واحدة. تخمينات كثيرة.",
    description:
      "يعطي رؤساء الجواسيس تلميحات بكلمة واحدة ليقودوا فريقهم إلى البطاقات الصحيحة على الشاشة المشتركة.",
  },
  spyfall: {
    tagline: "اعثر على الجاسوس.",
    description:
      "يعرف الجميع الموقع إلا لاعباً واحداً. اطرح أسئلة واقبض على الجاسوس قبل انتهاء الوقت.",
  },
  "impostor-hunt": {
    tagline: "لا تثق بأحد.",
    description:
      "أكملوا مهاماً سريعة معاً بينما يحاول لاعب خفي الاندماج معكم. صوّتوا لإخراجه.",
  },
  "survey-showdown": {
    tagline: "سمِّ أكثر الإجابات شيوعاً.",
    description:
      "يتسابق فريقان لذكر أشهر الإجابات عن سؤال استطلاع. جولات سريعة وضحك كثير.",
  },
  "bingo-night": {
    tagline: "علّم، اصرخ، افز.",
    description:
      "بينغو كلاسيكي بشاشة مشتركة وبطاقات شخصية على كل هاتف.",
  },
  "hangman-duel": {
    tagline: "خمّن الكلمة وأنقذ الرجل.",
    description:
      "يتسابق لاعبان لتخمين الكلمة المخفية نفسها. التخمينات الخاطئة تخسر نقاطاً.",
  },
  "twenty-questions": {
    tagline: "اسأل بذكاء. خمّن بسرعة.",
    description:
      "يفكر لاعب بشيء. ويسأل الباقون أسئلة بنعم أو لا لتخمينه.",
  },
  "secret-roles": {
    tagline: "فرق خفية. تصويت علني.",
    description:
      "يحصل اللاعبون على أدوار سرية ويتعاونون أو يتنافسون عبر عدة جولات.",
  },
  "color-clash": {
    tagline: "طابق بسرعة، واربح أكثر.",
    description:
      "مبارزة سريعة لمطابقة الألوان. اضغط اللون الصحيح قبل انتهاء المؤقت.",
  },
};

export function localizeGame<
  T extends { id: string; name: string; tagline: string; description: string },
>(game: T, lang: Lang): T {
  if (lang !== "ar") return game;
  const text = ar[game.id];
  if (!text) return game;
  return { ...game, tagline: text.tagline, description: text.description };
}
