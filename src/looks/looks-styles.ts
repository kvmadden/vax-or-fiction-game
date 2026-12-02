// The stylesheets of the three drawn looks. LookRoot loads this module only when a page first wears a look other
// than Today, so a page in Today, which is every phone in a room, every solo round and every site page, never
// downloads them. Every rule in them is scoped by :root[data-look].
import "./looks.css";
import "./studio.css";
import "./casefile.css";
import "./seventies.css";
// Solo play's own surfaces in each look (2026-11-12).
import "./solo-looks.css";
// The backer card and each look's text lift (2026-11-12).
import "./readability.css";
// The site pages, the 404 and the invalid room link (2026-11-13).
import "./page-looks.css";
