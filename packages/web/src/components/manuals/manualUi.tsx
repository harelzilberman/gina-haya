import { Link } from 'react-router-dom';

type Lang = 'he' | 'en';
const CHUPCHU_AVATAR = '/chupchu_head.jpg';

// Small pieces the manual widgets share.

export function ChupchuSays({ children }: { children: React.ReactNode }) {
  return (
    <div className="mp-chupchu-says">
      <img src={CHUPCHU_AVATAR} alt="" />
      <div>{children}</div>
    </div>
  );
}

export function SignInPrompt({ lang }: { lang: Lang }) {
  return (
    <ChupchuSays>
      {lang === 'he'
        ? <>כדי שאבדוק לפי המיקום של הגינה שלכם, <Link className="mp-link" to="/login">התחברו</Link>.</>
        : <>To check by your garden's location, <Link className="mp-link" to="/login">sign in</Link>.</>}
    </ChupchuSays>
  );
}

export function TimingError({ code, lang }: { code: string; lang: Lang }) {
  const noGarden = code === 'no_gardens' || code === 'garden_required' || code === 'garden_not_found';
  return (
    <ChupchuSays>
      {noGarden
        ? (lang === 'he'
            ? <>צריך גינה עם מיקום כדי לבדוק תזמון. <Link className="mp-link" to="/gardens">לגינות שלי</Link></>
            : <>I need a garden with a location to check timing. <Link className="mp-link" to="/gardens">My gardens</Link></>)
        : (lang === 'he' ? 'לא הצלחתי לטעון את הלוח כרגע. נסו שוב עוד רגע.' : "I couldn't load the calendar just now. Try again in a moment.")}
    </ChupchuSays>
  );
}
