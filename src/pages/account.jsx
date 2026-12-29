import { Ballpark } from '../ballpark.jsx';
import { useEffect, useState } from 'preact/hooks';
import * as db from '../db.js';
import { baseballToday } from '../lib/mlb.js';
import { Btn, Icon, Field, Loading, Seg, Sheet, Tiles, Top, toast, useSave } from '../ui.jsx';

const go = (p) => { location.hash = p; };
// The name is drawn, not typed, so it looks right before any font has loaded. The lettering is Yellowtail.
const WORD = 'M17.4 -35.4 16.6 -35.5H16.5Q15.6 -35.5 14.6 -36.2Q13.7 -37 13.7 -38.8Q13.7 -40.6 15.7 -43Q17.7 -45.3 21.1 -47.3Q24.5 -49.3 29.6 -50.5Q34.8 -51.8 40.4 -51.8Q52 -51.8 58.6 -47.2Q65.1 -42.7 65.1 -35.4Q65.1 -30.8 63.1 -26.3Q61 -21.7 57.6 -17.9Q54.2 -14 49.6 -10.7Q45.1 -7.3 40 -5Q29.2 0 19.3 0Q14.4 0 13.2 -0.8Q12.7 -1 12.2 -1.6Q11.8 -2.1 11.5 -2.3Q10.8 -2.7 10.8 -4.1Q10.8 -5.6 11.1 -6.7Q12.2 -10.6 20.9 -23.5Q29.5 -36.4 35.3 -44.3Q35.7 -44.9 39.4 -45.1Q40.9 -45.1 41.5 -44.9Q42.1 -44.7 42.1 -44.1Q42.1 -43.6 40.2 -41Q38.3 -38.3 28.1 -22.6Q18 -6.9 18 -6.5Q18 -6.1 21.2 -6.1Q24.4 -6.1 29 -7.4Q33.7 -8.8 37.8 -11Q42 -13.2 45.7 -16.1Q49.5 -19 52.1 -22Q58 -28.7 58 -33.9Q58 -39 53.3 -42.6Q48.6 -46.2 40.4 -46.2Q34.8 -46.2 29.9 -44.4Q25 -42.6 23.2 -41.1Q21.3 -39.7 21.3 -39.2Q21.3 -38.9 21.8 -38.9L23.3 -39.2Q23.6 -39.2 23.6 -39Q23.6 -38.9 23 -38.5Q22.4 -38.2 22 -37.7Q21.6 -37.3 20.1 -36.4Q18.6 -35.5 17.4 -35.4ZM83.8 -39.7Q83.8 -37.6 81.9 -35.5Q80 -33.5 77.9 -33.5Q75.8 -33.5 75.8 -35.6Q75.8 -37.8 77.7 -39.8Q79.5 -41.7 81.7 -41.7Q82.7 -41.7 83.2 -41.2Q83.8 -40.6 83.8 -39.7ZM78 -8.1Q78 -7 77.8 -6.6Q76 -3 72.1 -0.7Q68.3 1.5 65.4 1.5Q62.5 1.5 60.5 -0.4Q58.4 -2.3 58.4 -4.3Q58.4 -6.3 60.4 -10.1Q62.4 -13.9 64.4 -17.1Q66.4 -20.3 66.4 -20.6Q66.4 -20.9 65.6 -21.7Q64.9 -22.5 64.9 -22.9Q64.9 -23.2 66.4 -24.8Q67.9 -26.4 70 -28Q72.2 -29.6 73.3 -29.6Q74.5 -29.6 75.4 -28.6Q76.3 -27.6 76.3 -26.7Q76.3 -25.9 67.7 -11.1Q67.6 -10.9 67.1 -10.1Q66.6 -9.4 66.3 -8.9Q66.1 -8.4 65.7 -7.7Q65 -6.3 65 -5.3Q65 -4.1 66.6 -4.1Q68.3 -4.1 70.1 -5.2Q71.9 -6.4 73.2 -7.7Q76.6 -11.4 77 -11.4Q78 -11.4 78 -8.1ZM94.2 -5.6Q94.2 -4 96.3 -4Q97.5 -4 99.2 -5.1Q101 -6.3 102.4 -7.7Q106.2 -11.4 106.7 -11.4Q107.6 -11.4 107.6 -8.7Q107.6 -6 105.9 -5Q100.7 -0.3 97.9 0.7Q96.3 1.3 94.4 1.2Q92.5 1.2 90.6 -0.4Q88.7 -2.1 88.7 -4.4Q88.7 -6.7 90 -9.7Q91.2 -12.6 92.5 -14.8Q93.8 -16.9 95.6 -19.7Q97.5 -22.5 97.6 -23.2L97.6 -23.2Q96.4 -23.1 91.7 -18.5Q86.9 -13.9 83.9 -10.6Q80.8 -7.2 76.5 -1.5Q75.3 0.1 74.6 0.1Q73.8 0.1 72.5 -0.4Q71.3 -0.9 71 -1.1Q70.7 -1.3 70.7 -1.8Q70.7 -2.2 70.9 -2.8Q71.2 -3.5 71.4 -3.9Q71.7 -4.3 72.2 -5.2Q72.7 -6 74.3 -8.8Q76 -11.6 79.3 -17.2Q82.6 -22.8 83.2 -23.9Q84.6 -26.3 85.5 -27.4Q87.1 -29.4 91 -29.4Q91.8 -29.4 91.8 -28.4Q91.8 -26.7 88.7 -22L87.2 -19.7Q93.4 -26.6 97.7 -28.5Q99.8 -29.4 101.5 -29.4Q103.2 -29.4 104.2 -28.5Q105.2 -27.6 105.2 -26.5Q105.2 -25.4 104.4 -23.8Q103.7 -22.3 102.9 -21.1Q102.1 -19.9 100.8 -18Q99.6 -16.2 99.5 -16Q99.4 -15.9 98.9 -15.2Q98.5 -14.5 98.2 -14.1Q98 -13.8 97.5 -13Q97 -12.2 96.7 -11.6Q96.4 -11.1 96 -10.3Q95.5 -9.5 95.2 -8.9Q95 -8.3 94.7 -7.7Q94.2 -6.4 94.2 -5.6ZM131.3 -27.6Q132.7 -29.2 134.8 -29.3Q135.4 -29.4 136.3 -29.4Q137.2 -29.4 137.4 -29.1Q137.6 -28.9 137.8 -28.3Q138 -27.6 138 -27.5Q138.1 -27.5 138.1 -27.3Q138.1 -27.1 137.9 -26.9Q137.7 -26.7 137.5 -26.4Q137.2 -26.2 137.2 -26.2Q129.2 -14.7 120.9 -0.1Q129.5 -7.7 136.3 -11Q136.7 -11.2 137.1 -11.2Q137.7 -11.2 137.8 -10.5Q138 -9.8 138 -8.4Q138 -7 137.9 -6.7Q137.7 -6.4 136.2 -5.4Q134.7 -4.4 132.2 -2.9Q129.8 -1.3 127.1 0.6Q120.6 5.1 116.4 10.1Q111 16.6 108.7 20.6Q107.8 22.2 105.7 22.2Q101.6 22.2 101.6 18.3Q101.6 14.4 105.5 10.3Q108.4 7.2 110.8 5.2Q113.2 3.3 113.5 3Q116.1 -1 120.7 -8.3Q116.8 -4.3 113.1 -1.8Q109.5 0.6 107.7 0.6Q102.1 0.6 102.1 -4.2Q102.1 -7.9 104.1 -11.7Q106 -15.6 109 -18.6Q112 -21.6 115.5 -24Q118.9 -26.4 122.3 -27.7Q125.7 -29 128.1 -29Q130.6 -29 131.3 -27.6ZM129.2 -24.9Q125 -24 121.3 -22Q117.6 -19.9 115.3 -17.5Q112.9 -15.1 111.1 -12.6Q107.9 -8 107.9 -5.4Q107.9 -4.8 108.2 -4.8Q108.5 -4.8 109.6 -5.5Q110.6 -6.1 112.6 -7.7Q114.5 -9.2 116.9 -11.4Q122.5 -16.5 129.2 -24.9ZM160 -27Q160 -24.6 158.1 -22.8Q156.2 -21 153.7 -21Q152.9 -21 152.7 -21.4Q152.4 -21.8 152.4 -22.4Q152.4 -23 152.6 -23.6Q151.3 -23.2 149.7 -22.3Q148.1 -21.4 145.8 -19.6Q143.4 -17.8 143.4 -16.9Q143.4 -16.7 144.3 -16.7Q145.1 -16.7 146.9 -17.3Q148.7 -17.8 149.4 -17.8Q150.1 -17.8 150.3 -17.8Q150.8 -17.5 151.3 -16.7Q151.9 -15.8 151.9 -15.3Q151.9 -14.9 150.9 -14.1Q150 -13.3 148.8 -12.8Q147.6 -12.4 147.2 -12.2Q139.6 -7.9 139.6 -6.4Q139.6 -3.5 144.4 -3.5Q147.5 -3.5 150.6 -5.5Q153.2 -7.2 155.3 -8.9Q157.4 -10.6 158 -11Q158.6 -11.4 158.8 -11.4Q159.8 -11.4 159.8 -9.3Q159.8 -7.2 159.5 -6.5Q159.3 -5.9 158.1 -4.9Q150.3 1.4 143.4 1.4Q139.8 1.4 137.6 0.4Q133.5 -1.4 133.5 -5.2Q133.5 -10.2 140.4 -12.8Q139 -13.4 138.6 -14.4Q138.2 -15.3 138.2 -17.4Q138.2 -19.5 140.2 -21.9Q142.2 -24.3 145 -25.8Q151.4 -29.2 156.4 -29.2Q157.6 -29.2 158.8 -28.7Q160 -28.1 160 -27ZM170.5 -19.7Q179 -29.4 185 -29.4Q186.5 -29.4 187.4 -28.5Q188.4 -27.6 188.4 -26.2Q188.4 -24.8 186.4 -21.5Q184.4 -18.2 182.7 -15.9Q181.8 -14.7 180.6 -14.7Q179.5 -14.7 178.9 -15.6Q178.2 -16.4 178.2 -17.5Q178.2 -20 180.9 -23.2L180.8 -23.2Q179.7 -23.1 174.9 -18.5Q170.2 -13.9 166.9 -10.3Q163.6 -6.7 159.7 -1.5Q158.6 0.1 157.8 0.1Q157.1 0.1 155.8 -0.4Q154.5 -0.9 154.2 -1.1Q154 -1.3 154 -1.8Q154 -2.3 154.3 -3Q154.5 -3.7 155.3 -4.9Q156.1 -6.1 157.7 -8.9Q159.2 -11.6 162.6 -17.2Q165.9 -22.8 166.5 -23.9Q167.9 -26.3 168.8 -27.4Q170.4 -29.4 174.3 -29.4Q175.1 -29.4 175.1 -28.4Q175.1 -26.7 172 -22ZM188.5 -7.2 188.4 -6.6Q188.4 -5.7 189.1 -5.1Q189.8 -4.4 190.4 -4.4Q194.7 -4.4 198.1 -5.7Q201.4 -7 201.4 -8.3Q201.4 -9 200.2 -9.4Q199 -9.9 196.1 -10.5Q193.2 -11.2 191.9 -11.6Q190.6 -12 189.9 -12.3Q189.1 -12.6 188.3 -13.2Q186.6 -14.4 186.6 -16.7Q186.6 -19.1 188.4 -21.4Q190.1 -23.8 192.8 -25.4Q195.4 -27.1 198.4 -28.4Q204.4 -30.9 208.5 -30.9Q212.5 -30.9 213.5 -29.1Q213.8 -28.5 213.8 -27.8V-27.5Q213.8 -25.6 212.9 -24.5Q212.1 -23.4 210.4 -22.5Q208.6 -21.7 207.6 -21.7Q206.6 -21.7 206.3 -21.8Q206 -22 205.8 -22.2Q205.7 -22.4 205.4 -22.5Q205.1 -22.7 205.1 -23.1Q205.1 -23.5 205.5 -24Q205.8 -24.4 206 -24.9Q203.6 -24.8 201 -23.8Q198.4 -22.8 196.5 -21.6Q194.7 -20.4 193.5 -19.3Q192.2 -18.1 192.2 -17.6Q192.2 -17.1 193.9 -16.8Q201.4 -15.3 203.7 -14.2Q206.1 -13.1 207 -11.7Q207.9 -10.4 207.9 -9.2Q207.9 -6.9 206 -4.9Q204.2 -2.8 201.5 -1.5Q195.7 1.3 191.3 1.3Q187 1.3 185.4 0Q183.7 -1.3 183.7 -3.1Q183.7 -4.9 184.7 -6.4Q185.6 -8 187 -8Q188.5 -8 188.5 -7.2ZM256.7 -4.6Q248.8 0.7 241.3 0.7Q238.7 0.7 236.7 -0.7Q234.6 -2.1 233.5 -3.4Q231 -6.5 231 -11.9Q231 -17.4 234.6 -24.7Q238.2 -32 244.4 -38.6Q250.6 -45.1 258.3 -49.3Q266.1 -53.4 273.1 -53.4Q274.4 -53.4 275.7 -52.8Q276.9 -52.2 276.9 -51.4Q276.9 -50.6 276.5 -50.1Q276.1 -49.5 275.7 -48.9Q275.4 -48.3 275.1 -48.1Q276.3 -48.4 278.2 -48.4Q280.1 -48.4 281.9 -46.8Q283.7 -45.2 283.7 -43.3Q283.7 -41.3 282.7 -38.2Q281.8 -35 280 -31.5Q278.3 -28 275.7 -24.2Q273.2 -20.5 270.3 -16.9Q267.3 -13.3 263.8 -10.1Q260.3 -6.9 256.7 -4.6ZM264.7 -31.7Q264.7 -31 264.2 -31Q263.7 -31 262.1 -32.7Q260.6 -34.5 260.6 -35.7Q260.6 -38.4 264.3 -42Q268 -45.5 272.6 -47.4Q267.6 -47.1 260.9 -43.1Q254.2 -39.1 249.2 -33.4Q244.1 -27.8 241.1 -21.6Q238 -15.5 238 -11.6Q238 -9.3 239 -7.6Q240.1 -5.9 242.6 -5.9Q245.1 -5.9 248.6 -7.7Q252.2 -9.4 255.5 -12.2Q267.1 -22 273.6 -34Q276.2 -38.9 276.2 -40.8Q276.2 -41.5 275.7 -41.5Q274.2 -41.5 271.5 -39.6Q268.8 -37.7 266.7 -35.4Q264.6 -33.2 264.6 -32.2ZM293.1 -5.6Q293.1 -4 295.3 -4Q296.4 -4 298.2 -5.1Q299.9 -6.3 301.3 -7.7Q305.1 -11.4 305.6 -11.4Q306.6 -11.4 306.6 -8.7Q306.6 -6 304.9 -5Q299.7 -0.3 296.9 0.7Q295.3 1.3 293.4 1.2Q291.4 1.2 289.6 -0.4Q287.7 -2.1 287.7 -4.4Q287.7 -6.7 288.9 -9.7Q290.1 -12.6 291.4 -14.8Q292.7 -16.9 294.6 -19.7Q296.5 -22.5 296.6 -23.2L296.5 -23.2Q295.3 -23.1 290.6 -18.5Q285.9 -13.9 282.8 -10.6Q279.7 -7.2 275.5 -1.5Q274.3 0.1 273.5 0.1Q272.8 0.1 271.5 -0.4Q270.2 -0.9 269.9 -1.1Q269.6 -1.3 269.6 -1.8Q269.6 -2.2 269.9 -2.8Q270.1 -3.5 270.4 -3.9Q270.6 -4.3 271.1 -5.2Q271.7 -6 273.3 -8.8Q274.9 -11.6 278.2 -17.2Q281.5 -22.8 282.2 -23.9Q283.6 -26.3 284.4 -27.4Q286.1 -29.4 289.9 -29.4Q290.8 -29.4 290.8 -28.4Q290.8 -26.7 287.7 -22L286.1 -19.7Q292.4 -26.6 296.7 -28.5Q298.8 -29.4 300.5 -29.4Q302.1 -29.4 303.1 -28.5Q304.1 -27.6 304.1 -26.5Q304.1 -25.4 303.4 -23.8Q302.6 -22.3 301.8 -21.1Q301.1 -19.9 299.8 -18Q298.5 -16.2 298.4 -16Q298.3 -15.9 297.9 -15.2Q297.4 -14.5 297.2 -14.1Q297 -13.8 296.5 -13Q296 -12.2 295.7 -11.6Q295.3 -11.1 294.9 -10.3Q294.4 -9.5 294.2 -8.9Q293.9 -8.3 293.6 -7.7Q293.1 -6.4 293.1 -5.6ZM322.7 -25.4Q316.5 -17.4 310.7 -11Q310.6 -10.6 310.4 -9.4Q310.1 -8.2 310.1 -7Q310.1 -5.9 311.2 -4.9Q312.3 -3.9 313.9 -3.9Q315.5 -3.9 317.4 -5.1Q319.3 -6.3 320.6 -7.7Q324.3 -11.4 325.1 -11.4Q326 -11.4 326 -8.7V-8Q326 -6.6 325.5 -6Q322.4 -2.2 318.7 -0.4Q314.9 1.4 311.5 1.4Q308.1 1.4 306.3 -0.7Q304.5 -2.7 304.5 -6.4Q304.5 -13.4 308.3 -22.9Q312.1 -32.4 316.8 -39.1Q327.5 -54.2 333.1 -54.2Q334.8 -54.2 336.2 -53.2Q337.5 -52.2 337.5 -50.2Q337.5 -48.1 335.2 -43.8Q333 -39.5 329.9 -35Q326.7 -30.5 322.7 -25.4ZM331.5 -48.2Q331.5 -48.8 331.1 -48.8Q329.9 -48.8 324.5 -41.6Q319.1 -34.3 316.7 -30Q314.3 -25.7 312.2 -19.2Q316.4 -24.3 323.9 -35Q331.5 -45.7 331.5 -48.2ZM333.2 12Q333 12.2 332.1 13.8Q331.2 15.5 330.1 17.1Q329.1 18.8 327.5 20.3Q326 21.9 325 22Q323.9 22.1 323.6 22.1Q320.3 22.1 320.3 18.8Q320.3 14.8 324.4 9.5Q326 7.6 328.3 5.3Q330.7 3 330.9 2.7Q331.1 2.3 336.3 -7.5Q332.8 -3.7 329.9 -1.3Q326.9 1 324.1 1.3H323.9Q322.5 1.3 321.1 0.4Q319.7 -0.5 319.7 -2.8Q319.7 -6.3 321.6 -9.5Q322.2 -10.6 323.8 -13.3Q325.4 -15.9 326.8 -18.4Q328.1 -20.4 329.5 -23.1Q330.9 -25.7 331.6 -26.8Q332.3 -28 333 -28Q333.6 -28 334.6 -27.2Q335.7 -26.3 335.7 -25.2Q335.7 -24.1 330.9 -15.5Q326.2 -6.9 326.2 -5.7Q326.2 -5.4 326.5 -5.4Q327.5 -5.4 330.8 -8.2Q334.2 -10.9 338.2 -15.3Q342.7 -20.1 345.3 -24.1Q345.6 -24.6 345.8 -24.8Q346 -25.1 346.3 -25.6Q346.6 -26 346.8 -26.3Q347 -26.5 347.3 -26.9Q347.6 -27.2 347.8 -27.4Q348 -27.6 348.2 -27.8Q348.6 -28.1 349.1 -28.1Q349.6 -28.1 350.6 -27.9Q351.6 -27.7 351.8 -27.4Q352 -27.2 352.2 -27Q352.6 -26.6 352.6 -26.2Q352.6 -25.9 352.3 -25.3Q352 -24.8 348.9 -19.6Q339.9 -4.3 336.5 2.7Q342 -2 352 -11Q352.4 -11.3 352.8 -11.3Q353.9 -11.3 353.9 -7.9Q353.9 -6.9 353.5 -6.6Q342.7 1.7 333.2 12Z';
const Logo = ({ children }) => <header class="top hero"><h1><svg viewBox="0 0 320 166" role="img" aria-label="Dingers Only"><path d="M8 84C70 20 150-6 246 30" fill="none" stroke="var(--navy)" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 11" /><circle cx="264" cy="38" r="16" fill="#fff" stroke="var(--navy)" stroke-width="2" /><path d="M255 27c6 7 6 16 0 23M273 27c-6 7-6 16 0 23" fill="none" stroke="var(--red)" stroke-width="2" />
  <g transform="translate(160 118) rotate(-6) scale(.84) translate(-160 -118)"><path d="M310 134c-52 9-142 11-218 17-10 1-16 4-22 11 8-3 18-4 28-4 80-2 165-7 216-19 3-2 1-6-4-5z" fill="var(--red)" /><path transform="translate(-22.4 122)" d={WORD} fill="var(--navy)" /></g></svg></h1>{children}</header>;

const GoogleG = () => <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;

export function Welcome({ invite, onUser }) {
  const [mode, setMode] = useState(invite ? 'up' : 'in');
  const [f, setF] = useState({ name: '', email: '', pw: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => { db.googleReady().then(setGoogle, () => {}); }, []);
  const withGoogle = async () => {
    setErr(''); setBusy(true);
    try { await db.signInGoogle(); } catch (x) { setErr(db.friendly(x)); }
    setBusy(false);
  };
  const inp = (k) => ({ value: f[k], onInput: (e) => setF({ ...f, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      if (mode === 'up') { await db.signUp(f.name, f.email, f.pw); onUser(f.name.trim()); }
      else if (mode === 'in') await db.signIn(f.email, f.pw);
      else { await db.resetPassword(f.email); toast('If that email has an account, a reset link is on its way.'); setMode('in'); }
    } catch (x) { setErr(db.friendly(x)); }
    setBusy(false);
  };
  const t = { in: 'Sign in', up: 'Create account', reset: 'Send reset link' }[mode];
  return <><Logo><p>{invite ? 'You’ve been invited to a league. Make an account and pick your team.' : 'Fantasy baseball with your friends. Home runs and hit-by-pitches, nothing else.'}</p></Logo><main class="gate">
    <form class="card" onSubmit={submit}><h2>{t}</h2>
      {google && mode !== 'reset' && <><button type="button" class="btn google wide" disabled={busy} onClick={withGoogle}><GoogleG />Continue with Google</button><div class="or"><span>or use email</span></div></>}
      {mode === 'up' && <Field label="Your name" hint="This is what your league will see."><input required maxLength={30} autocomplete="name" {...inp('name')} /></Field>}
      <Field label="Email"><input required type="email" autocomplete="email" inputmode="email" {...inp('email')} /></Field>
      {mode !== 'reset' && <Field label="Password" hint={mode === 'up' ? 'At least 6 characters.' : null}><input required type="password" minLength={6} autocomplete={mode === 'up' ? 'new-password' : 'current-password'} {...inp('pw')} /></Field>}
      {err && <p class="err" role="alert">{err}</p>}
      <button class="btn primary wide" disabled={busy}>{busy ? 'One moment…' : t}</button>
      <div class="links">
        {mode !== 'in' && <button type="button" onClick={() => { setMode('in'); setErr(''); }}>I have an account</button>}
        {mode !== 'up' && <button type="button" onClick={() => { setMode('up'); setErr(''); }}>Create an account</button>}
        {mode === 'in' && <button type="button" onClick={() => { setMode('reset'); setErr(''); }}>Forgot password</button>}
      </div>
    </form></main><Ballpark /></>;
}

export function Join({ code }) {
  const [inv, setInv] = useState(undefined);
  const [busy, run] = useSave();
  useEffect(() => { db.lookUpInvite(db.cleanCode(code || '')).then(setInv, () => setInv(null)); }, [code]);
  if (inv === undefined) return <Loading text="Checking your invite" />;
  return <><Logo /><main class="gate"><div class="card">
    {inv ? <><h2>Join {inv.name}?</h2><p>You’ll pick your team next.</p>
      <Btn kind="primary wide" busy={busy} onClick={() => run(async () => go(`/l/${await db.joinLeague(db.cleanCode(code))}/overview`))}>Join league</Btn></>
      : <><h2>This invite isn’t active</h2><p>Your commissioner may have reset it. Ask them for a new link.</p></>}
    <Btn kind="wide" onClick={() => go('/')}>Go to my leagues</Btn></div></main><Ballpark /></>;
}

export function Home({ user, leagues }) {
  const [sheet, setSheet] = useState(null);
  return <><Logo /><main class="page">
    <div class="head"><h2>Your leagues</h2><button type="button" class="link" onClick={() => go('/account')}>Account</button></div>
    {leagues.length ? <ul class="list card flush">{leagues.map((l) => <li key={l.id}><button type="button" class="nav-row" onClick={() => go(`/l/${l.id}/overview`)}><b>{l.name}</b><Icon name="go" /></button></li>)}</ul>
      : <div class="card"><h3>No leagues yet</h3><p>Start one and invite your friends, or join with a code from your commissioner.</p></div>}
    <div class="row-btns"><Btn kind="primary" onClick={() => setSheet('new')}>Start a league</Btn><Btn onClick={() => setSheet('join')}>Join with a code</Btn></div>
    {sheet === 'new' && <NewLeague onClose={() => setSheet(null)} />}
    {sheet === 'join' && <JoinCode onClose={() => setSheet(null)} />}
  </main><Ballpark /></>;
}

function JoinCode({ onClose }) {
  const [code, setCode] = useState('');
  return <Sheet title="Join a league" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); go(`/join/${db.cleanCode(code)}`); }}>
    <Field label="Invite code or link"><input required autocapitalize="characters" autocomplete="off" value={code} onInput={(e) => setCode(e.target.value)} /></Field>
    <button class="btn primary wide" disabled={!db.cleanCode(code)}>Continue</button></form></Sheet>;
}

function NewLeague({ onClose }) {
  const today = baseballToday(), year = Number(today.slice(0, 4)), next = today.slice(5) >= '10-01' ? year + 1 : year;
  const [f, setF] = useState({ name: '', teamCount: 8, season: next, style: 'any' });
  const [busy, run] = useSave();
  return <Sheet title="Start a league" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); run(async () => go(`/l/${await db.createLeague({ ...f, name: f.name.trim() })}/overview`)); }}>
    <Field label="League name"><input required maxLength={40} value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} /></Field>
    <div class="field"><span>Teams</span><div class="stepper"><Btn aria-label="Fewer teams" disabled={f.teamCount <= 2} onClick={() => setF({ ...f, teamCount: f.teamCount - 1 })}><Icon name="minus" /></Btn><Tiles n={f.teamCount} /><Btn aria-label="More teams" disabled={f.teamCount >= 20} onClick={() => setF({ ...f, teamCount: f.teamCount + 1 })}><Icon name="plus" /></Btn></div></div>
    <Field label="Season" hint={f.season === next ? null : 'Practice league: uses the finished season’s real stats, good for a mock draft.'}><select value={f.season} onChange={(e) => setF({ ...f, season: Number(e.target.value) })}><option value={next}>{next}</option><option value={next - 1}>{next - 1} (practice)</option></select></Field>
    <div class="field"><span>Rosters</span><Seg label="Roster style" value={f.style} onChange={(style) => setF({ ...f, style })} options={[['any', 'Any position'], ['full', 'Full lineup']]} />
      <small>{f.style === 'full' ? 'Draft a real lineup: C, 1B, 2B, 3B, SS, 3 OF, DH and 1 HBP player.' : 'Draft any 7 HR players and 1 HBP player.'} You can change this before the draft.</small></div>
    <button class="btn primary wide" disabled={busy}>{busy ? 'Creating…' : 'Create league'}</button></form></Sheet>;
}

export function Account({ user, leagues, onRename }) {
  const [name, setName] = useState(user.name || '');
  const [del, setDel] = useState(false);
  const [pw, setPw] = useState('');
  const [busy, run] = useSave();
  const ids = leagues.map((l) => l.id);
  return <><Top title="Account" back /><main class="page">
    <form class="card" onSubmit={(e) => { e.preventDefault(); run(async () => { await db.renameMe(name.trim(), ids); onRename(name.trim()); }, 'Name saved'); }}>
      <Field label="Your name"><input required maxLength={30} value={name} onInput={(e) => setName(e.target.value)} /></Field>
      <p class="muted">Signed in as {user.email}. Your league can’t see your email.</p>
      <button class="btn primary" disabled={busy || !name.trim() || name.trim() === user.name}>Save name</button></form>
    <ul class="list card flush"><li><a class="nav-row" href="#/alerts"><b>Notifications</b><Icon name="go" /></a></li></ul>
    <div class="card"><Btn kind="wide" onClick={() => { go('/'); db.logOut(); }}>Sign out</Btn><Btn kind="wide quiet-danger" onClick={() => setDel(true)}>Delete my account</Btn></div>
    {del && <Sheet title="Delete your account?" onClose={() => setDel(false)}><form onSubmit={(e) => { e.preventDefault(); run(() => db.deleteAccount(pw, ids), 'Account deleted'); }}>
      <p>This removes you from every league and can’t be undone. Your teams stay so someone else can take over.</p>
      {db.hasPassword() ? <Field label="Enter your password to confirm"><input type="password" required autocomplete="current-password" value={pw} onInput={(e) => setPw(e.target.value)} /></Field> : <p class="muted">Google will ask you to confirm it’s you.</p>}
      <button class="btn danger wide" disabled={busy}>{busy ? 'Deleting…' : 'Delete account'}</button></form></Sheet>}
  </main><Ballpark /></>;
}
