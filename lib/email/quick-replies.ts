/** Ready text for common answers. A blank to fill in is written as ___. */
export const QUICK_REPLIES = [
  {
    label: "Ask for the details",
    text: `Thank you for your message. To give you a price, please send us:

1. Your artwork. Any format is fine.
2. The size in inches.
3. Where it goes, for example left chest, cap or jacket back.
4. The file format you need, for example DST or PES.`,
  },
  {
    label: "Give a price",
    text: `Thank you for the details. The price for this design is $___.

We can have it ready within ___ hours. You pay after the files are ready, and revisions are free.

Shall we start?`,
  },
  {
    label: "How to order",
    text: `You can place your order here: https://www.genxdigitizing.com/client/new-order

Upload your artwork, tell us the size, and choose how soon you need it. We email you when the files are ready.`,
  },
  {
    label: "Working on your change",
    text: `Thank you for telling us. We are making the change now and will email you when the new files are ready. There is no extra charge.`,
  },
];

export const hasBlank = (text: string) => text.includes("___");
