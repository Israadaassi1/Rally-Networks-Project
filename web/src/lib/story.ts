// The page's argument, one chapter per scroll step. The bike stays pinned
// while these pass beneath it; each chapter brings its own photograph,
// its own pose for the bike and its own light.
//
// Every photograph is a public-domain image of the Sahara seen from above,
// downloaded into /public/assets and credited in the footer. They show the
// world the rally runs through, never the team's own work.

export type Chapter = {
  id: "intro" | "course" | "control" | "ambush";
  label: string;
  photo: string;
  alt: string;
  title?: string;
  text?: string;
};

export const CHAPTERS: Chapter[] = [
  {
    id: "intro",
    label: "Start",
    photo: "/assets/dune-types-in-the-issaouane-erg-eastern.jpg",
    alt: "Wind-sculpted dunes of the Issaouane Erg, photographed by an astronaut from orbit",
  },
  {
    id: "course",
    label: "The course",
    photo: "/assets/grand-erg-occidental-and-grand-erg-oriental.jpg",
    alt: "The Grand Erg Oriental seen from orbit, with the Tunisian coast at the top right",
    title: "Three machines, one dune sea.",
    text: "HQ holds 192.168.100.10. Two riders take their addresses from DHCP. All three race on one private network, intnet.",
  },
  {
    id: "control",
    label: "Race control",
    photo: "/assets/star-dunes-algeria-aster.jpg",
    alt: "Star dunes in the Algerian Sahara seen from orbit, scattered like the nodes of a network",
    title: "Seven requests, seven verdicts.",
    text: "200, 400, 401, 403, 404, 405 and 500, all from one standard-library Python server. Every line can be read in review.",
  },
  {
    id: "ambush",
    label: "The ambush",
    photo: "/assets/view-of-chains-of-star-sand-dunes.jpg",
    alt: "Red linear dunes photographed from Skylab, with the camera's registration crosses",
    title: "Then someone cuts the line.",
    text: "An ARP spoof and IP forwarding put an attacker in the middle, and the login crosses in plain text. HTTPS is the cure we name.",
  },
];

export const TEAM = [
  { name: "Israa Daassi", role: "Infrastructure & networking" },
  { name: "Maether Guennichi", role: "HTTP server & code review" },
  { name: "Hiba Allah Msallem", role: "Attack operator" },
  { name: "Ahmed Said", role: "Capture, evidence & presentation" },
];
