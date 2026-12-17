export function FamilyArt() {
  return (
    <svg className="family-art" viewBox="0 0 520 455" aria-hidden="true">
    <defs><linearGradient id="sun" x2="0" y2="1"><stop stopColor="#ffe5af"/><stop offset="1" stopColor="#fff3df"/></linearGradient><linearGradient id="coat" x2="1" y2="1"><stop stopColor="#29978a"/><stop offset="1" stopColor="#035953"/></linearGradient></defs>
    <circle cx="292" cy="231" r="188" fill="url(#sun)"/><path fill="#accfc0" d="M0 383Q80 224 181 281T396 246Q456 169 520 160V455H0"/><path fill="#71af9f" d="M75 455Q139 323 286 345T520 246V455"/><g fill="#397e71"><path d="M489 455Q460 339 505 276Q528 323 489 455M486 455Q406 414 416 339Q465 363 486 455M464 455Q375 452 351 401Q440 399 464 455"/><path d="M72 455Q2 414 8 345Q62 365 72 455M72 455Q47 347 107 313Q119 369 72 455"/></g>
    <path d="M71 144q13-15 29-1q7-23 25-19M424 88q9-12 21-3q3-16 18-17" fill="none" stroke="#4d867d" strokeWidth="4" strokeLinecap="round"/>

    <path fill="#193d42" d="M262 192Q206 106 298 75C374 48 410 109 409 165C406 234 490 214 448 317L300 303Z"/>
    <path fill="url(#coat)" d="M208 455Q193 277 275 238L343 213Q434 218 457 361L478 455Z"/>
    <path fill="#ffbc90" d="M293 194L303 257Q328 292 366 218L333 166Z"/><path fill="#d58161" d="M297 222L326 195L299 244Z"/>
    <path fill="#ffc8a0" d="M263 113Q240 143 245 166L233 189Q232 194 246 195Q255 238 292 225Q319 219 337 181Q363 181 354 154Q349 143 335 156Q312 149 298 104Z"/>
    <path fill="#193d42" d="M232 144Q233 79 302 79L316 107Q285 139 232 144"/>
    <g stroke="#463a33" strokeLinecap="round" fill="none" strokeWidth="3.5"><path d="M258 166q6 6 13-2M254 155l10-3M263 203q11 3 17-8"/></g><ellipse cx="285" cy="182" rx="13" ry="7" fill="#ef967b"/><circle cx="344" cy="182" r="5" fill="#fff0c9"/>

    <path d="M76 455Q73 315 152 290L215 282Q287 297 320 455" fill="#ee925c"/><path d="M158 273L151 315Q174 352 214 308L207 262Z" fill="#e89c70"/>
    <circle cx="111" cy="194" r="41" fill="#b0c3c4"/><path d="M128 275C76 244 94 149 169 146Q239 135 245 218L167 287Z" fill="#f8fbf6"/>
    <path d="M151 235Q132 218 130 239Q130 256 151 256Q177 308 217 291Q241 280 240 249Q259 245 249 236L236 221Q233 188 208 181Q199 215 158 222Z" fill="#ffd0a3"/>
    <path d="M108 206Q124 247 156 263L150 287Q102 274 102 222" fill="#c4d4d2"/>
    <g stroke="#513f35" strokeWidth="3.5" fill="none" strokeLinecap="round"><path d="M207 230q7 4 13-3M212 263q-9 1-14-6M206 216l10-3"/><circle cx="216" cy="230" r="18" strokeWidth="2.5"/><path d="M198 228L153 234" strokeWidth="2.5"/></g><ellipse cx="184" cy="245" rx="12" ry="7" fill="#f3a17e"/><circle cx="145" cy="255" r="5" fill="white"/>
    <path d="M131 302Q169 355 220 296L242 306Q195 394 118 317Z" fill="#fff2da"/>
    <path d="M155 455Q145 396 171 371T233 380L258 455" fill="#ffb57a"/>
    <path d="M403 311Q443 445 384 454L244 407L267 350L348 363L343 321" fill="#21887e"/><path d="M267 350Q233 323 202 331Q176 333 165 360Q163 373 178 370Q177 387 194 380Q196 396 213 384Q233 370 248 393Z" fill="#ffc49c"/>
    <path d="M353 363l-9-43M270 355l-19 49" fill="none" stroke="#075f5a" strokeWidth="4" strokeLinecap="round"/>
    </svg>
  );
}

export function BrandMark() {
  return <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="13" fill="#00685e"/><path d="M9 23Q8 11 19 20Q26 5 32 15Q36 23 20 32Z" fill="#aff1d9"/><circle cx="13" cy="12" r="4" fill="#ffcf84"/></svg>;
}

const paths = {
  home: "M3 11L12 3L21 11V21H15V14H9V21H3Z",
  care: "M8 5H5V22H19V5H16M9 3H15V7H9ZM8 12H16M8 16H14",
  pin: "M21 10C21 16 12 22 12 22S3 16 3 10A9 9 0 1 1 21 10M15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10",
  book: "M3 4Q8 3 12 6Q16 3 21 4V20Q16 19 12 22Q8 19 3 20ZM12 6V22",
  talk: "M3 3H21V17H11L6 21V17H3Z M7 9H17M7 13H12",
};

export function LineIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
