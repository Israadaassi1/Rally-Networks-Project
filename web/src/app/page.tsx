import Deck from "@/components/Deck";

export default function Page() {
  return (
    <main>
      {/* Scroll reveals wait for JavaScript to mark them visible; without it,
          show everything. (The load entrance is plain CSS and needs no script.) */}
      <noscript>
        <style>{`.reveal>.reveal-in{clip-path:none!important;opacity:1!important}.stagger>*{opacity:1!important;transform:none!important}`}</style>
      </noscript>
      <Deck />
    </main>
  );
}
