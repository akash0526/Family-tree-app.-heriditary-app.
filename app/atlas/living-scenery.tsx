import { memo, useId } from 'react';
import { leaves, motes } from '../../lib/living-art';
import styles from './living-tree.module.css';

const trunks = 'M626 850 C691 801 712 721 716 631 C719 557 693 524 661 492 C606 436 505 405 412 355 C330 313 254 244 132 217 C86 207 58 194 0 168 L0 110 C65 144 116 151 169 159 C340 183 351 249 488 292 C605 329 654 369 701 417 C672 321 632 236 581 158 C554 118 503 76 423 45 L448 11 C616 45 690 134 738 239 C770 309 785 348 798 407 C823 310 844 277 884 236 C947 167 1042 150 1130 95 C1166 73 1207 39 1231 0 L1291 0 C1225 117 1128 149 1060 192 C980 239 926 290 919 363 C998 297 1104 292 1220 262 C1331 234 1414 187 1580 108 L1580 169 C1452 241 1369 284 1250 317 C1146 347 1035 372 973 430 C897 499 875 556 892 632 C911 720 950 786 1046 850 Z';
const roots = 'M767 661 C716 751 647 786 474 831 C400 851 329 848 273 850 L550 850 C685 836 757 806 814 764 C869 824 997 846 1134 850 L1344 850 C1154 818 1041 778 1011 748 C942 726 906 701 864 661 Z';
const grain = [
  'M725 850 C784 725 842 609 786 511 C723 397 634 363 521 322 C430 294 385 276 284 211',
  'M879 850 C841 751 886 684 842 569 C814 496 812 391 841 302 C883 205 948 187 1074 135',
  'M802 809 C833 753 819 638 796 581 C765 507 712 464 626 424 C523 382 451 365 371 311',
  'M930 827 C856 674 870 591 890 531 C935 422 986 387 1132 345 C1239 316 1435 261 1517 204',
  'M702 393 C649 300 658 228 545 120 C520 97 491 79 461 70',
  'M826 399 C856 328 901 303 930 274 C963 239 1013 208 1069 187',
];

export default memo(function LivingScenery() {
  const id = useId();
  return <svg className={styles.scenery} viewBox="0 0 1580 850" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id={`${id}-mist`} cx="51%" cy="31%" r="68%"><stop stopColor="#4c7762"/><stop offset=".47" stopColor="#244b45"/><stop offset="1" stopColor="#101c25"/></radialGradient>
      <linearGradient id={`${id}-bark`} x1="0" x2="1" y1="0" y2=".8"><stop stopColor="#223f36"/><stop offset=".35" stopColor="#746951"/><stop offset=".54" stopColor="#a0875b"/><stop offset=".66" stopColor="#55513d"/><stop offset="1" stopColor="#292e28"/></linearGradient>
      <linearGradient id={`${id}-light`} x1=".3" y1="0" x2=".7" y2="1"><stop stopColor="#ffe5a2" stopOpacity=".26"/><stop offset="1" stopColor="#ffe5a2" stopOpacity="0"/></linearGradient>
      <clipPath id={`${id}-trunk`}><path d={trunks}/></clipPath>
    </defs>
    <rect width="1580" height="850" fill={`url(#${id}-mist)`}/>
    <g fill="#b7d8a5" opacity=".12">
      <path d="M0 635 Q130 580 271 633 T531 616 Q672 593 812 652 T1163 614 T1580 603 V850 H0Z"/>
      <path d="M0 678 Q130 636 266 694 T536 711 Q711 646 981 688 T1287 628 T1580 705 V850 H0Z"/>
    </g>
    <g fill="none" stroke="#1a3734" opacity=".72" strokeLinecap="round">
      <path d="M189 850Q210 664 174 510T184 179 M173 399Q107 310 5 293 M187 345Q277 251 389 255" strokeWidth="24"/>
      <path d="M1387 850Q1346 585 1399 427T1380 90 M1395 488Q1465 372 1580 364 M1387 522Q1313 440 1168 438" strokeWidth="30"/>
      <path d="M62 641Q85 516 39 387T35 223 M1497 651Q1447 519 1501 390T1519 197" strokeWidth="13"/>
    </g>
    <path d="M485 0H774L1244 728 1097 719Z M890 0H1019L468 774 401 741Z" fill={`url(#${id}-light)`} />
    <path d={roots} fill="#434939"/>
    <path d={trunks} fill={`url(#${id}-bark)`}/>
    <g clipPath={`url(#${id}-trunk)`} fill="none" strokeLinecap="round">
      {grain.map((d, i) => <g key={d}><path d={d} stroke="#292e25" strokeWidth={5 + i % 3} opacity=".45"/><path d={d} stroke="#d5bc86" strokeWidth="1.6" opacity=".43" transform="translate(4 0)"/></g>)}
      <path d="M603 851Q789 752 718 613T496 424M954 841Q853 628 943 517T1188 361" stroke="#e2cb91" strokeWidth="16" opacity=".14" />
    </g>
    <g fill="none" stroke="#789063" strokeWidth="3" opacity=".62" strokeLinecap="round">
      <path d="M126 152 Q772 215 610 731 M399 209Q611 368 585 550 T588 825 M1155 211Q1047 331 1084 535 T1100 706 M1379 221Q1290 329 1316 514"/>
    </g>
    <g>{leaves.map(({ id, x, y, r, ratio, rotate, color, opacity }) => <ellipse key={id} cx={x} cy={y} rx={r} ry={r * ratio} transform={`rotate(${rotate} ${x} ${y})`} fill={color} opacity={opacity} />)}</g>
    <g fill="#e6efac">{motes.map(({ id, x, y, r, opacity }) => <circle key={id} cx={x} cy={y} r={r} opacity={opacity}/>)}</g>
  </svg>;
});
