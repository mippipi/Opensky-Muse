// Frequent Whisper mishearings of Japanese command words, corrected before
// direct-command and pointing checks only. The transcript shown to the
// person and sent to the model is unchanged. Patterns are anchored to
// command-shaped phrases so ordinary sentences are not rewritten.
const corrections = [
  // 「イコール」 misheard with a leading consonant swap.
  [/(?:ピ|ビ|リ)コール/g, "イコール"],
  // 「ポインタで指差しして」 heard as ポイント/指させて etc.
  [
    /(?:ポインタ|ポイント)で指(?:差し|さし|させ|さ)て(?:ください)?/g,
    "指差して",
  ],
  [/指(?:させ|さ)て(?:ください)?/g, "指差して"],
  [/指差しして/g, "指差して"],
  // 「起動して」 mishearings at the end of an open command.
  [/(?:機動し|きどうし|起動し)て$/g, "起動して"],
  // 「クリック」/「スクロール」 dropped long vowels.
  [/クリク(?=して|$)/g, "クリック"],
  [/スクロル(?=して|$)/g, "スクロール"],
];
function correctJapanese(text) {
  if (typeof text !== "string") return text;
  let out = text;
  for (const [pattern, replacement] of corrections)
    out = out.replace(pattern, replacement);
  return out;
}
module.exports = { correctJapanese };
