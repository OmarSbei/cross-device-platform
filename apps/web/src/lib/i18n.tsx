import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "en" | "ar";

const LANG_KEY = "tessera.lang";

const en = {
  languageSwitch: "العربية",
  room: "Room",
  leave: "Leave",
  leaveRoom: "Leave room",
  shareInvite: "Share invite",
  almostIn: "Almost in",
  whatCallYou: "What should we call you?",
  nameShows: "This name shows on the shared screen. You can play as a guest.",
  yourName: "Your name",
  joinRoom: "Join room",
  orEnterAnother: "Or",
  enterAnotherCode: "enter another code",
  cantJoin: "Can't join this room",
  tryAnotherCode: "Try another code",
  backHome: "Back home",
  joiningRoom: "Joining room",
  connectionLost: "Connection lost. Reconnecting…",
  checkServer: "Check that the server runs at",
  lobby: "Lobby",
  youAreIn: "You're in.",
  keepOpen: "Keep this page open. The host starts the game.",
  inTheRoom: "In the room",
  waitingStart: "Waiting for the host to start…",
  waitingChoose: "Waiting for the host to choose a game…",
  startingGame: "Starting the game…",
  finalResults: "Final results",
  youWin: "You win!",
  youFinished: "You finished",
  points: "points",
  startRematch: "Start a rematch",
  hostCanRematch: "The host can start a rematch.",
  reconnecting: "Reconnecting…",
  connected: "Connected",
  dismiss: "Dismiss",
  playingAs: "Playing as",
  waitingNextQuestion: "Waiting for the next question…",
  questionOf: "Question",
  of: "of",
  streak: "streak",
  answerChoices: "Answer choices",
  answerNotSent: "Your answer did not reach the server. Try again.",
  answerLocked: "Answer locked. Look at the big screen for the result.",
  tapOne: "Tap one answer before the timer ends.",
  correct: "Correct",
  notThisTime: "Not this time",
  noAnswer: "No answer",
  score: "Score",
  standings: "Standings",
  quickGuess: "Quick Guess",
  answerLockedWinners: "Answer locked. Look at the big screen for the winners.",
  youAreWinner: "You are a winner",
  winners: "Winners",
  night: "Night",
  dawn: "Dawn",
  discussion: "Discussion",
  vote: "Village vote",
  finished: "Finished",
  wolvesWin: "Wolves win",
  villageWins: "Village wins",
  yourSideWon: "Your side won",
  yourSideLost: "Your side lost",
  youWereA: "You were a",
  youSurvived: "You survived.",
  youEliminated: "You were eliminated.",
  alive: "Alive",
  out: "Out",
  yourSecretRole: "Your secret role",
  yourPack: "Your pack",
  talkItOut: "Talk it out",
  talkDesc:
    "Who voted strangely? Who was too quiet? The vote starts when the timer ends.",
  doctorSaved: "The doctor saved the target.",
  takenInNight: "was taken in the night.",
  noOneTaken: "No one was taken.",
  choiceLocked: "Choice locked",
  chooseTarget: "Choose a target",
  voteToRemove: "Vote to remove",
  waitOthers: "Wait for the other devices. You can change nothing until the next phase.",
  youAreOut: "You are out",
  outDesc: "Stay quiet and watch. The game ends when one side wins.",
  latest: "Latest",
  nightRound: "Night",
} as const;

export type TKey = keyof typeof en;
type Key = TKey;

const ar: Record<Key, string> = {
  languageSwitch: "English",
  room: "غرفة",
  leave: "مغادرة",
  leaveRoom: "مغادرة الغرفة",
  shareInvite: "مشاركة الدعوة",
  almostIn: "على وشك الدخول",
  whatCallYou: "بماذا نناديك؟",
  nameShows: "يظهر هذا الاسم على الشاشة المشتركة. يمكنك اللعب كضيف.",
  yourName: "اسمك",
  joinRoom: "انضم إلى الغرفة",
  orEnterAnother: "أو",
  enterAnotherCode: "أدخل رمزاً آخر",
  cantJoin: "لا يمكن الانضمام إلى هذه الغرفة",
  tryAnotherCode: "جرّب رمزاً آخر",
  backHome: "العودة للرئيسية",
  joiningRoom: "جارٍ الانضمام إلى الغرفة",
  connectionLost: "انقطع الاتصال. جارٍ إعادة الاتصال…",
  checkServer: "تأكد من أن الخادم يعمل على",
  lobby: "غرفة الانتظار",
  youAreIn: "أنت داخل.",
  keepOpen: "أبقِ هذه الصفحة مفتوحة. المضيف يبدأ اللعبة.",
  inTheRoom: "في الغرفة",
  waitingStart: "بانتظار المضيف ليبدأ…",
  waitingChoose: "بانتظار المضيف ليختار لعبة…",
  startingGame: "جارٍ بدء اللعبة…",
  finalResults: "النتائج النهائية",
  youWin: "لقد فزت!",
  youFinished: "أنهيت في المركز",
  points: "نقطة",
  startRematch: "ابدأ جولة جديدة",
  hostCanRematch: "يمكن للمضيف بدء جولة جديدة.",
  reconnecting: "جارٍ إعادة الاتصال…",
  connected: "متصل",
  dismiss: "إغلاق",
  playingAs: "تلعب باسم",
  waitingNextQuestion: "بانتظار السؤال التالي…",
  questionOf: "السؤال",
  of: "من",
  streak: "متتالية",
  answerChoices: "خيارات الإجابة",
  answerNotSent: "لم تصل إجابتك إلى الخادم. حاول مرة أخرى.",
  answerLocked: "تم قفل الإجابة. انظر إلى الشاشة الكبيرة للنتيجة.",
  tapOne: "اختر إجابة قبل انتهاء الوقت.",
  correct: "صحيح",
  notThisTime: "ليس هذه المرة",
  noAnswer: "لا توجد إجابة",
  score: "النتيجة",
  standings: "الترتيب",
  quickGuess: "تخمين سريع",
  answerLockedWinners: "تم قفل الإجابة. انظر إلى الشاشة الكبيرة للفائزين.",
  youAreWinner: "أنت من الفائزين",
  winners: "الفائزون",
  night: "الليل",
  dawn: "الفجر",
  discussion: "النقاش",
  vote: "تصويت القرية",
  finished: "انتهت",
  wolvesWin: "فاز الذئاب",
  villageWins: "فازت القرية",
  yourSideWon: "فاز فريقك",
  yourSideLost: "خسر فريقك",
  youWereA: "كنت",
  youSurvived: "لقد نجوت.",
  youEliminated: "تم استبعادك.",
  alive: "حي",
  out: "خارج",
  yourSecretRole: "دورك السري",
  yourPack: "قطيعك",
  talkItOut: "تحدثوا",
  talkDesc: "من صوّت بشكل غريب؟ من كان هادئاً كثيراً؟ يبدأ التصويت عند انتهاء المؤقت.",
  doctorSaved: "أنقذ الطبيب الهدف.",
  takenInNight: "أُخذ في الليل.",
  noOneTaken: "لم يُؤخذ أحد.",
  choiceLocked: "تم قفل الاختيار",
  chooseTarget: "اختر هدفاً",
  voteToRemove: "صوّت للإقصاء",
  waitOthers: "انتظر الأجهزة الأخرى. لا يمكنك التغيير حتى المرحلة التالية.",
  youAreOut: "أنت خارج اللعبة",
  outDesc: "ابقَ هادئاً وشاهد. تنتهي اللعبة عندما يفوز أحد الفريقين.",
  latest: "الأحدث",
  nightRound: "الليل",
};

const dictionaries: Record<Lang, Record<Key, string>> = { en, ar };

interface I18nValue {
  lang: Lang;
  dir: "ltr" | "rtl";
  setLang: (lang: Lang) => void;
  toggle: () => void;
  t: (key: Key) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function readLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === "ar" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(readLang);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggle = useCallback(() => {
    setLangState((current) => {
      const next: Lang = current === "en" ? "ar" : "en";
      try {
        localStorage.setItem(LANG_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      dir: lang === "ar" ? "rtl" : "ltr",
      setLang,
      toggle,
      t: (key: Key) => dictionaries[lang][key] ?? en[key],
    }),
    [lang, setLang, toggle],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
