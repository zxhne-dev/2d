# Plan budowy przeglądarkowego silnika FPS 2.5D bez modeli 3D

**Wersja 1.1 · Dynamiczna sfera wektorowa · Projekt techniczny i plan wdrożenia · 17 grudnia 2026**

| Obszar | Decyzja projektowa |
|---|---|
| Świat | Rzut XY w metrach, odcinki ścian, przedziały wysokości, obiekty i kolizje 2D |
| Sfera | Środek w oku gracza, warstwy SVG o zmiennej pozycji kątowej, głębokości i widoczności |
| Widok | Perspektywa pierwszoosobowa, swobodny obrót poziomy, pochylenie kamery, kucanie |
| Ilustracje | Edytowalne SVG z Inkscape, warstwy materiałów, punkty kontrolne i maski |
| Postacie | Kierunkowe ilustracje, szkielet 2D, deformacja, korekty sylwetki i zasłaniania |
| Wykonanie | TypeScript, WebGL2, Web Audio, narzędzia do przetwarzania zasobów przed publikacją |
| Pierwszy cel | Grywalna scena na komputerze z klawiaturą i myszą, 60 kl./s przy 1280 × 720 na wybranym sprzęcie testowym |
| Rezultat tego dokumentu | Specyfikacja do implementacji. Parametry jakości i wydajności są kryteriami do zmierzenia w prototypie |

**Odpowiedzialność za realizację.** Po osobnym poleceniu rozpoczęcia prac to ja, jako asystent programistyczny, przygotuję kod silnika, narzędzia do SVG, scenę demonstracyjną, testy i paczkę do uruchomienia. Polecenia techniczne w tym dokumencie są moją listą zadań wykonawczych. Użytkownik określa kierunek projektu i ocenia rezultat. Nie musi samodzielnie pisać kodu, konfigurować repozytorium ani wykonywać kolejnych etapów planu.

**Zakres tej rewizji.** Dokumentacja koncepcji sfery i jej integracji z silnikiem. Przykłady kodu z wersji 1.0 pozostają materiałem referencyjnym. Nie rozpoczęto implementacji silnika. Nowe kryteria odbioru opisują przyszłe testy.

**Gdzie opisano sferę.** Rozdziały 1.5–1.6 przedstawiają zachowanie grafik, rozdział 4.0 opisuje obliczenia, rozdział 10.2 określa aktualizację warstw, a testy T19–T26 służą do kontroli wyników.

**Od czego zacząć.** Zbuduj dwa małe demonstratory. W pierwszym przejdź przez drzwi, patrząc jednocześnie w bok i w górę. W drugim obejdź animowaną postać z odległości 2 m. Połącz je dopiero wtedy, gdy futryna poprawnie zasłania obraz, a obrót postaci zachowuje ciągłość konturu. Te dwa eksperymenty rozstrzygają, czy warto inwestować w szczegółowe ilustracje.

## Spis treści

1. [Granice projektu i decyzje techniczne](#1-granice-projektu-i-decyzje-techniczne)
2. [Scena wzorcowa i mierzalny efekt końcowy](#2-scena-wzorcowa-i-mierzalny-efekt-końcowy)
3. [Architektura i organizacja kodu](#3-architektura-i-organizacja-kodu)
4. [Układy współrzędnych i projekcja perspektywiczna](#4-układy-współrzędnych-i-projekcja-perspektywiczna)
5. [Format poziomu, ruch i zapytania przestrzenne](#5-format-poziomu-ruch-i-zapytania-przestrzenne)
6. [Pętla gry, sterowanie i płynność kamery](#6-pętla-gry-sterowanie-i-płynność-kamery)
7. [Produkcja fotorealistycznej grafiki w Inkscape](#7-produkcja-fotorealistycznej-grafiki-w-inkscape)
8. [Postać wielokierunkowa i ciągły obrót](#8-postać-wielokierunkowa-i-ciągły-obrót)
9. [Szkielet, chód i płynne zachowanie przeciwnika](#9-szkielet-chód-i-płynne-zachowanie-przeciwnika)
10. [Renderer WebGL2 i zasłanianie](#10-renderer-webgl2-i-zasłanianie)
11. [Światło, materiały i fotorealizm w ruchu](#11-światło-materiały-i-fotorealizm-w-ruchu)
12. [Moduł FPS, ręce, celownik i dźwięk](#12-moduł-fps-ręce-celownik-i-dźwięk)
13. [Budżet wydajności i pamięci](#13-budżet-wydajności-i-pamięci)
14. [Harmonogram wdrożenia i zależności](#14-harmonogram-wdrożenia-i-zależności)
15. [Testy automatyczne i ocena jakości obrazu](#15-testy-automatyczne-i-ocena-jakości-obrazu)
16. [Diagnostyka, ryzyka i publikacja](#16-diagnostyka-ryzyka-i-publikacja)
17. [Lista odbiorowa pierwszej grywalnej wersji](#17-lista-odbiorowa-pierwszej-grywalnej-wersji)
18. [Samodzielny test matematyki w JavaScript](#18-samodzielny-test-matematyki-w-javascript)
19. [Dokumentacja techniczna do implementacji](#19-dokumentacja-techniczna-do-implementacji)

---

## 1. Granice projektu i decyzje techniczne

### 1.1. Co dokładnie oznacza brak modeli 3D

1. Autor rysuje plan pomieszczeń na płaszczyźnie. Przy ścianie zapisuje dolną i górną wysokość, materiał oraz zachowanie.
2. Przeciwnik istnieje w symulacji jako okrąg na mapie, przedział wysokości, kierunek, stan i parametry ruchu. Jego wygląd określają obrazy oraz punkty sterujące 2D.
3. Silnik wylicza projekcję końców odcinka dla kilku wysokości. Dla każdej ściany przekazuje do GPU cztery narożniki w przestrzeni projekcji. Wypełnienie czworokąta wymaga dwóch trójkątów.
4. Siatka deformacyjna ramienia ma współrzędne 2D i współrzędne tekstury UV. Rig, czyli układ kości i punktów kontrolnych, działa na płaszczyźnie ilustracji.
5. Zasoby projektu nie zawierają brył postaci, scen z programu 3D, modeli OBJ/FBX/glTF, szkieletów przestrzennych ani modeli obracanych poza silnikiem w celu uzyskania sprite’ów.

W obliczeniach występują wysokość, odległość od kamery, wektory kierunkowe i bufor głębokości. To koszt poprawnej perspektywy. Liczba wymiarów opisu zasobów i liczba składowych wektora używanego do projekcji to dwie odrębne właściwości silnika.

### 1.2. Co oznacza grafika wektorowa

| Warstwa procesu | Format i odpowiedzialność |
|---|---|
| Koncepcja | Referencja fotograficzna lub obraz wygenerowany przez AI, przechowywany poza paczką gry |
| Źródło produkcyjne | SVG z krzywymi, gradientami, maskami i trwałymi identyfikatorami |
| Dane ruchu | Współrzędne punktów 2D, krzywe animacji, wagi kości i kolejność warstw |
| Dane wykonawcze | Tekstury wygenerowane z SVG, lokalne siatki 2D i parametry materiałów |
| Ekran | Obraz rastrowy o rozdzielczości wybranej w ustawieniach |

**Wariant podstawowy** zachowuje wektorowe źródła i ruch. Pamięć GPU przechowuje m.in. zrasteryzowane gradienty i detale. Dzięki temu koszt złożonej ilustracji jest w dużej mierze ponoszony podczas budowania paczki.

**Wariant ściśle wektorowy** wymaga własnego odtwarzania wypełnień, obrysów, masek i gradientów w czasie gry. Po eksperymencie z jedną ścianą i jedną ręką można wybrać ten wariant dla wybranych warstw. Wymaga osobnego budżetu i testów zgodności z wyglądem w Inkscape. Rozdział 7 podaje sposób przeprowadzenia próby.

### 1.3. Ograniczenia pierwszej wersji

- Jeden poziom podłogi i sufitu. Ściany pionowe. Brak podestów przechodzących nad inną dostępną przestrzenią.
- Pełny obrót wokół osi pionowej. Pochylenie kamery początkowo od −55° do +55°. Bez przechyłu bocznego w pierwszej implementacji.
- Przeciwnik stoi na tej samej podłodze co obserwator. Dla bardzo stromych kątów trzeba będzie dorysować osobne widoki.
- Jeden typ przeciwnika, jeden zestaw wyposażenia, jedna broń gracza i drzwi z pojedynczym panelem przesuwnym. Bez trybu sieciowego.
- Bez swobodnego oglądania obiektu od spodu, luster, fizyki brył i proceduralnego przewracania zwłok. Upadek przeciwnika ma autorską animację kierunkową.

### 1.4. Najważniejsze decyzje i warunki ich zmiany

| Decyzja | Uzasadnienie | Kiedy ją zmienić |
|---|---|---|
| Projektowanie ścian z odcinków | Prawidłowe piony przy pochyleniu i przewidywalne zasłanianie | Gdy pomiary wykażą, że duża liczba niewidocznych ścian dominuje w czasie klatki, dodać sektory |
| Raycasting do zapytań | Jeden algorytm obsługuje interakcję, wykrywanie wzroku i strzały | Przy większej mapie dodać indeks przestrzenny, zachować te same wyniki |
| Pełny bufor głębokości | Jedna odległość na kolumnę obrazu nie opisuje niskiej osłony ani otworu nad nią | Uproszczenia dopuścić wyłącznie w osobnym trybie o ograniczonej kamerze |
| 8 widoków roboczych, 16 docelowych | Łatwy pomiar kosztu i jakości przed powieleniem pracy | Dorysowywać przede wszystkim kąty z błędami konturu |
| Przetwarzanie SVG poza grą | Stabilna praca niezależnie od liczby filtrów w źródle | Geometrię obliczać w czasie gry tam, gdzie wymaga tego animacja, skala lub modyfikacja kształtu |

### 1.5. Sfera wektorowa wokół oka gracza

**Gracz znajduje się zawsze w środku sfery.** Wyobraź sobie, że na jej wewnętrznej stronie widzisz drzwi, ściany, podłogę i postać. Każdy punkt rysunku ma swój kierunek od oka. Po kroku w bok bliska futryna przesuwa się na sferze szybciej niż sylwetka w głębi korytarza. W szczelinie między nimi odsłania się wcześniej niewidoczny fragment ściany. To właśnie ta różnica ruchów daje wrażenie głębi.

Sfera ma promień umowny 1. Jej środek przesuwa się razem z okiem, a osie pozostają zgodne z osiami poziomu. Nie trzeba tworzyć siatki kuli, importować modelu ani wyświetlać panoramy o stałej rozdzielczości. Sferę opisuje **zbiór kierunków z przypisanymi warstwami wektorowymi**. Każda warstwa zachowuje oryginalny kontur, punkt zaczepienia w świecie, skalę fizyczną, regułę deformacji i maskę widoczności. Zajęty zakres kątów zależy od położenia obserwatora.

| Dane | Co przechowuje silnik | Kiedy zmieniają się dane |
|---|---|---|
| Oryginał ilustracji | Ścieżki SVG, gradienty, punkty ruchu, warstwy ukryte pod innymi | Po edycji zasobu |
| Umocowanie w świecie | Odcinek i wysokości, obszar podłogi lub środek postaci oraz skala | Przy ruchu obiektu, otwarciu drzwi lub zmianie poziomu |
| Położenie na sferze | Kierunki konturu, zakres kątowy, reguła odtworzenia UV i odległości | Przy zmianie położenia oka, animacji lub ruchu obiektu |
| Widoczność w danym kierunku | Uporządkowane przecięcia, pokrycie maską, identyfikator pierwszej widocznej powierzchni | Przy zmianach wzajemnego położenia i zasłaniania |
| Obraz na ekranie | Perspektywiczny wycinek sfery w zadanym polu widzenia | W każdej wyświetlanej klatce |

#### Różnica między obrotem, krokiem i zmianą pozy

| Zdarzenie | Co stanie się na sferze | Co pozostanie stałe |
|---|---|---|
| Obrót głowy w prawo w miejscu | Okno obserwacji przejdzie na większe azymuty. Przedmioty przesuną się na ekranie w lewo | Kierunki do nieruchomych przedmiotów względem osi świata |
| Krok w prawo | Bliski i daleki kontur rozsuną się o różne kąty | Wymiary przedmiotów i ich grafiki źródłowe |
| Podejście do drzwi | Kąt między ościeżnicami wzrośnie. Przy przejściu krawędzie wyjdą poza boczne granice kadru i znajdą się za graczem | Szerokość otworu w metrach |
| Kucnięcie | Obniży się środek sfery. Górna krawędź skrzyni może zasłonić twarz przeciwnika | Wysokość skrzyni i położenie stóp przeciwnika |
| Obrót przeciwnika w miejscu | Zmieni się jego kontur, widoczna strona twarzy oraz kolejność ręki i tułowia | Kotwica pod stopami |
| Otwarcie drzwi | Kurczy się obszar sfery zajęty przez panel, a odsłonięte kierunki wskazują dalsze powierzchnie | Skala wzoru oraz napisu na panelu |
| Zmiana FOV | Zmieniają się rozpiętość i powiększenie okna obserwacji | Położenia na sferze, odległości i kolizje |

Przy samym obrocie światło latarki i ekranowa broń mogą się zmienić. Nie wymaga to przesuwania nieruchomych grafik po sferze.

#### Dlaczego potrzebne są dodatkowe warstwy

Z pojedynczego obrazu 360° nie da się wiarygodnie odtworzyć przestrzeni za zamkniętymi drzwiami. Ściana za drzwiami, wnętrze korytarza i dalsza strona postaci muszą istnieć jako osobne źródła. Widok jest składany ponownie dla nowej pozycji oka. Kilkakrotne rozciąganie obrazu poprzedniej klatki powodowałoby narastające zniekształcenia i puste miejsca.

Dla grafiki koncepcyjnej wnętrza oddzielę tło, architekturę, dalsze obiekty, elementy ruchome i pierwszy plan. Uzupełnię ukryte części rysunku, zanim przypiszę warstwom skalę. Daleki krajobraz za oknem może mieć stałe współrzędne kątowe, jeśli gracz nigdy się do niego nie zbliża. Rama okna, szyba i bliskie zabudowania wymagają osobnego przeliczenia.

### 1.6. Przykład paralaksy w laboratorium

Oko znajduje się w (4, 2, 1,6). Na tej samej wysokości zaznaczamy na panelu punkt (4, 6, 1,6), a w głębi korytarza drugi punkt (4, 10, 1,6). Oba leżą początkowo w kierunku 0°. Do pomiaru włączamy podgląd ukrytych konturów. Po przesunięciu oka o 0,5 m w prawo bez obrotu otrzymamy

| Wielkość | Punkt na panelu | Punkt w głębi |
|---|---:|---:|
| Głębokość wzdłuż osi widoku | 4 m | 8 m |
| Nowy azymut | −7,125° | −3,576° |
| Przesunięcie na ekranie przy f = 960 px | −120 px | −60 px |
| Nowa współrzędna ekranowa X | 840 px | 900 px |

Różnica położeń na ekranie wyniesie 60 px. Przy zamkniętym panelu daleki punkt pozostaje zasłonięty. Po otwarciu pojawia się na X = 900 px. To pierwszy test, który odróżnia dynamiczną sferę od płaskiego przewijania panoramy.

Dla drzwi szerokich na 2 m obserwowanych na wprost kąt zajmowany na sferze wynosi 2 · atan(1 m / odległość). W odległości 4 m jest to 28,07°, przy 2 m już 53,13°, a przy 1 m dokładnie 90°. Przy tym samym FOV 90° otwór zajmuje odpowiednio 480, 960 i 1920 px szerokości ekranu. Do wyznaczania pikseli służy projekcja perspektywiczna. Liniowe mnożenie stopni przez liczbę pikseli na stopień sprawdzi się jedynie w rozwiniętej panoramie diagnostycznej.

## 2. Scena wzorcowa i mierzalny efekt końcowy

### 2.1. Układ laboratorium

Scena ma stale znane wymiary, żeby błędy były powtarzalne. Przyjmij oś X w prawo na planie, Y do góry na planie oraz Z pionowo nad podłogą. Wartości w kodzie zapisano z kropką dziesiętną.

| Element | Parametry | Zastosowanie testowe |
|---|---|---|
| Pomieszczenie | X od 0 do 8 m, Y od 0 do 6 m | Podejście do ściany, obrót i obejście obiektu |
| Korytarz | X od 3 do 5 m, Y od 6 do 15 m | Perspektywa i widoczność na kilku odległościach |
| Podłoga i sufit | Z = 0 oraz 3,2 m | Tekstura co 1 m, szwy w narożnikach |
| Otwór drzwiowy | X od 3 do 5 m, Y = 6 m, Z od 0 do 2,4 m | Panel i stałe nadproże od 2,4 do 3,2 m |
| Start gracza | (4, 2), wysokość oka 1,60 m, kierunek +Y | Symetryczny kadr odniesienia |
| Przeciwnik w korytarzu | (4, 10), wzrost 1,80 m, przodem do gracza | Zasłanianie drzwiami i trafienia |
| Pozycja testu obrotu | Przeciwnik w (4, 3), kamera porusza się po okręgu o promieniu 2 m | Ciągłość widoków i zachowanie stóp |
| Niska osłona | X od 4,25 do 4,85 m, Y od 8 do 8,45 m, wysokość 1,10 m | W osobnym teście przesuń cel na X = 4,6 m |
| Lampa | (4, 4), wysokość 2,95 m | Stały materiał odniesienia, skóra, metal i tkanina |

Dla niskiej osłony potrzebny jest również jej wierzch. W wersji pierwszej traktuj go jako prostokątny obszar XY z wysokością 1,10 m. To także powierzchnia dla zapytań skierowanych w dół.

### 2.2. Sześć scenariuszy odbioru

| ID | Działanie | Spodziewany wynik |
|---|---|---|
| S1 | Stań na starcie, popatrz na drzwi przy 90° poziomego pola widzenia | W 1920 × 1080 otwór zajmuje 480 px szerokości i 576 px wysokości |
| S2 | Otwórz drzwi do 25%, 50%, 75%, następnie przejdź na ukos | Widoczne światło otworu zgadza się z obszarem kolizji z uwzględnieniem promienia gracza |
| S3 | Idź wzdłuż ściany i zmieniaj pochylenie od −55° do +55° | Linie fug pozostają ciągłe, narożniki nie znikają przy przekraczaniu płaszczyzny bliskiej |
| S4 | Obejdź zatrzymaną, potem idącą postać w obu kierunkach | Bez odbicia stron ciała, podwójnego konturu i przeskoku na granicy 360° |
| S5 | Ustaw cel za osłoną i skieruj celownik na widoczną głowę, potem na zakryte nogi | Pierwsze zapytanie wskazuje postać, drugie wskazuje osłonę |
| S6 | Przejdź trasę po zmianie rozdzielczości, utracie fokusu i wznowieniu | Bez skoku kamery, zaległych kroków, serii strzałów i zablokowanego klawisza |

Każdy scenariusz zapisz jako zestaw warunków początkowych i poleceń powiązanych z numerami kroków symulacji. Po wdrożeniu nagrywania można odtwarzać identyczną trasę w tygodniowych porównaniach wydajności.

## 3. Architektura i organizacja kodu

### 3.1. Podział odpowiedzialności

```mermaid
flowchart TD
    A["Plan SVG i opis poziomu"] --> C["Kompilator zasobów"]
    B["Ilustracje SVG i animacje"] --> C
    C --> D["Mapa i dane kolizji"]
    C --> E["Atlasy, kości i materiały"]
    F["Polecenia wejściowe"] --> G["Symulacja o stałym kroku"]
    D --> G
    G --> H["Stan do wyświetlenia"]
    H --> I["Poza 2D i kotwice ilustracji"]
    E --> I
    I --> L["Sfera kierunków i głębokości"]
    L --> J["Perspektywiczny wycinek w WebGL2"]
    L --> M["Podgląd 360° i kontrola trafień"]
    H --> K["Zdarzenia dźwiękowe"]
```

Reguła zależności jest prosta. Uruchomienie symulacji w testach ma być możliwe bez przeglądarki. Import zasobów jest osobnym programem uruchamianym podczas budowania gry. Wyłącznie moduły platformowe odwołują się bezpośrednio do zdarzeń okna, kontekstu graficznego i urządzenia audio.

### 3.2. Proponowane katalogi

| Katalog | Najważniejsze pliki | Zakres |
|---|---|---|
| `src/core/` | `clock.ts`, `math.ts`, `rng.ts` | Czas, funkcje liczbowe, losowość z ziarnem |
| `src/platform/` | `input.ts`, `canvas.ts`, `audio.ts` | Mysz, klawisze, zmiana rozmiaru, audio i pauza |
| `src/world/` | `level.ts`, `queries.ts`, `sweep.ts`, `doors.ts` | Dane świata, przecięcia, kolizje i obiekty ruchome |
| `src/sim/` | `step.ts`, `player.ts`, `agents.ts`, `combat.ts` | Logika niezależna od liczby klatek |
| `src/view/` | `snapshot.ts`, `camera.ts`, `projection.ts` | Interpolacja stanu i kamera |
| `src/sphere/` | `directions.ts`, `layers.ts`, `panorama.ts` | Kierunki sferyczne, zasięgi kątowe, odległości radialne i podgląd 360° |
| `src/animation/` | `rig.ts`, `views.ts`, `walk.ts`, `ik.ts`, `masks.ts` | Kontur, kończyny, warstwy i trafienia |
| `src/render/` | `device.ts`, `passes.ts`, `atlas.ts`, `lighting.ts` | Zasoby GPU, kolejność rysowania, diagnostyka |
| `src/render/shaders/` | `panel.vert`, `surface.frag`, `actor.frag`, `output.frag` | Programy GLSL ES 3.00 |
| `src/debug/` | `overlay.ts`, `replay.ts`, `capture.ts` | Podgląd mapy, promieni, kości i pomiarów |
| `art/source/` | `maps/`, `actors/`, `props/`, `materials/`, `weapon/` | Oryginały SVG, opis punktów i parametry |
| `art/reference/` | `concepts/`, `palette/`, `credits/` | Koncepcje, warunki oświetlenia i pochodzenie prac |
| `tools/` | `compile-level.ts`, `bake-svg.ts`, `pack.ts`, `validate.ts` | Budowanie zasobów i raporty błędów |
| `public/generated/` | `manifest.json`, `levels/`, `textures/`, `rigs/` | Wynik kompilacji odczytywany przez grę |
| `tests/` | `unit/`, `fixtures/`, `visual/`, `perf/` | Testy matematyki, danych, obrazu i czasu pracy |

### 3.3. Uruchomienie repozytorium

Przyjmij Node.js w wybranej wersji LTS, npm, Vite, TypeScript z `strict: true`, Vitest i Playwright. Zanotuj wersje Node.js oraz Inkscape. Sprawdź skrypt eksportu na wybranym systemie i zapisz plik blokady zależności. Gracz potrzebuje przeglądarki z WebGL2. Narzędzia autorskie są potrzebne tylko twórcy.

```bash
npm create vite@latest silnik-25d -- --template vanilla-ts
cd silnik-25d
npm install
npm install -D vitest @playwright/test tsx ajv
npx playwright install chromium
npm run dev
```

Powyższe polecenia inicjalizują pusty projekt. Przed kolejnymi etapami utwórz własne zadania w `package.json`. Po zbudowaniu pierwszej działającej konfiguracji w CI używaj `npm ci`.

| Zadanie do utworzenia | Implementacja i oczekiwany rezultat |
|---|---|
| `npm run assets:check` | `tsx tools/validate.ts` sprawdza identyfikatory, jednostki, mapy, zgodność widoków i odwołania |
| `npm run assets:build` | `tsx tools/build-assets.ts` uruchamia eksport, kompilację i pakowanie, zapisuje sumy kontrolne |
| `npm run typecheck` | `tsc --noEmit` odrzuca błędy typów |
| `npm run test:unit` | `vitest run` wykonuje testy z ustalonym ziarnem |
| `npm run test:visual` | `playwright test` uruchamia sceny przy znanym rozmiarze bufora i czasie |
| `npm run build` | Sprawdzenie zasobów, ich budowa, kontrola typów, następnie `vite build` |
| `npm run preview` | Lokalny podgląd wygenerowanej paczki poprzez HTTP |

### 3.4. Minimalne interfejsy między modułami

```typescript
type V2 = readonly [number, number]
type Point = { xy: V2, z: number }
type Camera = {
  eye: Point, yaw: number, pitch: number,
  fovX: number, width: number, height: number,
  near: number, far: number
}
type Wall = {
  id: string, a: V2, b: V2, z0: number, z1: number,
  material: string, u0: number, flags: number
}
type Actor = {
  id: number, xy: V2, bottom: number, radius: number,
  height: number, yaw: number, distanceWalked: number,
  state: string, stateTime: number, rigId: string
}
type Command = {
  tick: number, move: V2, look: V2,
  usePressed: boolean, firePressed: boolean, crouch: boolean
}
type Hit = {
  id: string, t: number, point: Point, zone?: string
}
```

Przykładowe funkcje publiczne to `loadLevel(data)`, `step(world, command, dt)`, `castRay(scene, origin, dir, mask)`, `samplePose(actor, camera, time)` i `render(frame)`. Zwracaj `null` dla braku trafienia. W zapytaniach rozróżnij parametr promienia od drogi w metrach. Nie wkładaj do danych symulacji uchwytów WebGL ani elementów DOM.

## 4. Układy współrzędnych i projekcja perspektywiczna

### 4.0. Przejście od rysunku do sfery i z powrotem

Dla punktu P otrzymanego z kotwicy oraz lokalnych współrzędnych ilustracji wyznaczamy wektor Q = P − E, gdzie E jest aktualnym położeniem oka. Odległość radialna ρ to długość Q. Kierunek jednostkowy s = Q/ρ określa miejsce na sferze. Pomijamy normalizację punktu w samym oku i obsługujemy powierzchnie przecinające oko regułami przycinania.

- **Azymut λ** = atan2(s.x, s.y), liczony od +Y w kierunku +X.
- **Elewacja θ** = atan2(s.z, hypot(s.x, s.y)), dodatnia powyżej poziomu oka.
- **Kierunek odwrotny** s = (sin λ · cos θ, cos λ · cos θ, sin θ).
- **Punkt świata** P = E + ρ · s. Dwa różne punkty mogą mieć ten sam kierunek i różne odległości.
- **Głębokość kamery** d = ρ · dot(s, F). Do projekcji kamery wykorzystujemy d, a do pomiaru fizycznej odległości ρ.

#### Dwa sposoby obliczania tego samego obrazu

**Tryb wzorcowy.** Dla wybranego piksela wyznaczamy promień D według rozdziału 4.5 i normalizujemy do s. Sprawdzamy przecięcia w tym kierunku z obrysami ścian, zakresami wysokości, podłogą, sufitem, panelami i maskami postaci. Z przecięcia odzyskujemy współrzędne lokalne rysunku. Dla ściany od A do B parametr poziomy to część przebytej długości odcinka, a pionowy wynika z wysokości przecięcia. Po uporządkowaniu trafień według ρ pierwsza nieprzezroczysta próbka kończy wyszukiwanie. Przezroczyste warstwy przepuszczają odpowiednią część obrazu z dalszych trafień. Przy promieniu jednostkowym parametr drogi jest równy ρ. Przy D z rozdziału 4.5 parametrem jest d. Nie wolno ich porównywać bez przeliczenia.

**Tryb gry.** Wyznaczamy kierunki widocznych fragmentów ilustracji i od razu rzutujemy je na ekran. Dla punktu s położenie poziome wynosi W/2 + f · dot(s,R)/dot(s,F), a pionowe H/2 − f · dot(s,U)/dot(s,F). Po podstawieniu s = Q/ρ wspólny czynnik 1/ρ się skraca. Dlatego zwykłe równania z rozdziału 4.2 obliczają dokładnie ten sam wycinek sfery bez pośredniego zapisywania panoramy. Do interpolacji materiałów zachowujemy rzeczywistą głębokość d. Zastąpienie wszystkich odległości promieniem 1 zniszczyłoby zasłanianie i korekcję UV.

W praktyce ściany zostaną przetworzone grupowo przez GPU, a kierunki podłogi i sufitu zostaną obliczone bezpośrednio dla pikseli. Oba sposoby korzystają ze wspólnej definicji sfery. Wersja wzorcowa pozwoli wykryć odchylenia szybkiej ścieżki na wybranych pikselach bez kosztu testowania całej mapy dla każdego piksela w każdej klatce.

#### Kontury, szew i bieguny

- Odcinek prosty w świecie po normalizacji leży na łuku wielkiego koła, o ile nie przechodzi przez środek sfery. W rozwinięciu panoramy łuk może być zakrzywiony. Proste połączenie końców w układzie λ, θ może dać fałszywy kontur.
- Przy krzywych Béziera najpierw obliczamy punkty źródła, następnie ich kierunki. Samo rzutowanie uchwytów kontrolnych i ponowne użycie zwykłej krzywej sześciennej daje przybliżenie. Dzielimy segmenty adaptacyjnie według błędu ekranowego z rozdziału 7.6. Kontrolujemy również ćwiartki krzywej, ponieważ sam środek może nie ujawnić przegięcia.
- Gdy obrys przecina granicę −180°/+180°, wybieramy ciągły zakres lokalny, np. 179°–181°. W rozwinięciu rysujemy dwie przycięte części przy przeciwległych brzegach. W symulacji pozostaje jeden obiekt i jeden identyfikator.
- W pobliżu zenitu i nadiru azymut staje się nieokreślony. Do obliczeń używamy wektora s, a kąty pozostawiamy do wizualizacji. Podłoga i sufit zachowują współrzędne materiału wynikające z XY.
- Jeżeli oko przekracza płaszczyznę drzwi, nie interpolujemy konturu przez środek ekranu między klatkami. Odtwarzamy kierunki z oryginalnych punktów, przycinając osobno fragmenty znajdujące się za kamerą.

#### Podgląd całej sfery

W trybie diagnostycznym F9 rozwinie sferę na prostokąt 2:1, domyślnie 1024 × 512 px. Dla współrzędnych obrazu u, v w zakresie 0–1 stosujemy λ = 2π(u − 0,5) i θ = π(0,5 − v). Środek oznacza kierunek +Y, boki kierunek −Y. Zaznaczymy środek widzenia, obrys aktualnego kadru obliczony z promieni jego krawędzi i wybrany obiekt. Kolor, odległość radialna i identyfikator powierzchni będą trzema osobnymi warstwami kontrolnymi.

Pełne 360° będzie generowane na żądanie z tego samego stanu co zwykły kadr. Po zatrzymaniu symulacji można porównać obie reprezentacje. Podgląd nie będzie teksturą wejściową dla widoku FPS, dzięki czemu jego niska rozdzielczość nie ograniczy ostrości gry.

### 4.1. Konwencje obowiązujące w całym silniku

| Wielkość | Reguła |
|---|---|
| Pozycja, odległość, czas | Metry i sekundy. Wartości wejściowe w milisekundach przeliczać na granicy modułu |
| Kąt poziomy ψ | 0 oznacza +Y. Dodatni obrót prowadzi w prawo do +X |
| Kąt pionowy φ | Dodatni przy patrzeniu w górę |
| Wartości kątów | Radiany w funkcjach. Stopnie w edytorze, ustawieniach i przykładach liczbowych |
| Ekran | Początek w lewym górnym rogu, X w prawo, Y w dół |
| Układ lokalny ilustracji | X w prawo, Y w dół, wspólne punkty odniesienia wszystkich ujęć |
| Oś pionowa świata | Z rośnie w górę. Kierunek przodu kamery oznaczamy F, głębokość oznaczamy d |
| Bufor renderowania | W i H w pikselach fizycznego bufora sceny po przeskalowaniu. Wymiary CSS mogą być inne |

Po zmianie wielkości okna zaktualizuj jednocześnie bufor, `viewport`, ogniskową, cele renderowania i przelicznik wskaźnika. Kąty zachowuj w danych kamery. Ogniskową licz na nowo.

### 4.2. Baza kamery

Wylicz raz dla każdej kamery trzy prostopadłe wersory. Iloczyn skalarny oznaczono kropką.

```text
F0 = (sin ψ,  cos ψ, 0)
R  = (cos ψ, -sin ψ, 0)
Z  = (0, 0, 1)
F  = cos φ · F0 + sin φ · Z
U  = cos φ · Z  - sin φ · F0
```

Dla punktu P oraz oka E oblicz wektor różnicy Q = P − E. Następnie wyznacz współrzędne boczną r, pionową u i głębokość d.

```text
r = dot(Q, R)
u = dot(Q, U)
d = dot(Q, F)
f = W / (2 · tan(FOVx / 2))
FOVy = 2 · atan(H / (2 · f))
sx = W/2 + f · r/d
sy = H/2 - f · u/d
```

Dla pojedynczego punktu przed dzieleniem sprawdź warunek `near ≤ d ≤ far`. Dla całego panelu stosuj współrzędne jednorodne z następnej sekcji, aby bezpiecznie obsłużyć przejście odcinka za kamerę.

Przy φ = 0 wysokość pionowego obiektu wynosi `f · wysokość / d`. Przy pochyleniu rzutuj głowę i stopy osobno. Pozioma linia horyzontu ma współrzędną `H/2 + f · tan(φ)`. Może wypaść poza ekran.

### 4.3. Ściany i wspólna głębokość

Początkowo ustaw `near = 0.05` m i `far = 64` m. Ściana o końcach A, B i zakresie wysokości z0–z1 wyznacza cztery punkty w kolejności `A_dół, B_dół, B_góra, A_góra`. Użyj indeksów `0,1,2, 0,2,3`. W pierwszej wersji wyłącz odrzucanie tylnych stron ścian. Podczas kompilacji odrzuć ich duplikaty.

Dla każdego punktu wylicz r, u i d. Współrzędne dla `gl_Position` w standardowym WebGL2 przy zakresie głębokości [0, 1] po przekształceniu okna wynoszą

```text
A = (far + near) / (far - near)
B = 2 · far · near / (far - near)
clip = (2 · f · r / W, 2 · f · u / H, A · d - B, d)
depth01(d) = 0.5 · (A - B/d) + 0.5
```

Pozostaw d w czwartej składowej. GPU przytnie trójkąty do widoku i interpoluje UV z korekcją perspektywy. Gdy oba końce ściany są poza ekranem, środek nadal może być widoczny. Test widoczności oparty wyłącznie na narożnikach spowoduje znikanie długich powierzchni.

Przykładowy kompletny shader wierzchołków dla wariantu z r, u i d obliczonymi po stronie CPU

```glsl
#version 300 es
precision highp float;
layout(location = 0) in vec3 aCamera;
layout(location = 1) in vec2 aUV;
uniform vec2 uScale;
uniform vec2 uDepth;
out vec2 vUV;

void main() {
    float d = aCamera.z;
    gl_Position = vec4(uScale * aCamera.xy,
                       uDepth.x * d - uDepth.y, d);
    vUV = aUV;
}
```

Przekaż `uScale = (2f/W, 2f/H)` i `uDepth = (A, B)`. Dla dużej liczby paneli przenieś przeliczenie iloczynów skalarnych do shadera. Test porównujący CPU i GPU powinien pozostać bez zmian.

### 4.4. Teksturowanie ścian

1. Oblicz długość odcinka `L = hypot(Bx − Ax, By − Ay)`. Dla materiału zapisz fizyczny rozmiar pojedynczego powtórzenia `tileW` i `tileH`.
2. Na początku odcinka ustaw `U = u0`, na końcu `U = u0 + L/tileW`. Po podziale długiej ściany zachowaj narastające U.
3. Dla tekstury o górnej krawędzi w V = 0 przyjmij `V = (zRef − z)/tileH`. Wspólne `zRef` zapewnia stałą wysokość pasa z farbą lub fug.
4. Użyj samodzielnych, powtarzalnych tekstur dla rozległych ścian. Atlas służy głównie do niepowtarzalnych naklejek i elementów postaci.
5. Namaluj na materiale kontrolnym liczby, strzałkę w górę i niesymetryczne litery. Przejdź wzdłuż wszystkich ścian. Odwrócone oznaczenie ujawnia błąd orientacji.

### 4.5. Odwrotna projekcja, podłoga i sufit

Dla pozycji obrazu (sx, sy) zbuduj kierunek promienia D. Współrzędne środka piksela mają przesunięcie 0,5 względem liczb całkowitych. W shaderze używającym `gl_FragCoord` odwróć oś pionową do konwencji dokumentu przez `sy = H − gl_FragCoord.y`.

```text
a = (sx - W/2) / f
b = (H/2 - sy) / f
D = F + a · R + b · U
P(t) = E + t · D
t = (zPlane - E.z) / D.z
```

Zachowaj nienormalizowany D. Ponieważ `dot(F, D) = 1`, parametr t jest dokładnie głębokością d. Długość drogi do próbki to `t · length(D)`. Odległość do zaniku światła i głębokość testu widoczności mają dzięki temu jednoznaczne znaczenie.

- Gdy `abs(D.z) < 1e-6`, pomiń przecięcie z poziomą powierzchnią.
- Gdy `D.z < 0`, sprawdź podłogę, w przeciwnym razie sufit. Odrzuć wynik poza zakresem bliskim i dalekim.
- Oblicz UV z `P.xy`, uwzględniając rozmiar płytki i przesunięcie materiału.
- W pełnoekranowym przebiegu wyprowadź `gl_FragDepth = depth01(t)` dla każdego zachowanego fragmentu. W ścieżkach bez przecięcia wykonaj `discard`.
- Dla wierzchu skrzyni użyj rzutu czterech narożników XY z przypisaną wysokością. W teście promienia sprawdź, czy punkt przecięcia należy do prostokąta.

Jedna nieskończona podłoga działa w zamkniętym poziomie ze wspólną wysokością. Po wprowadzeniu podłóg na różnych wysokościach ogranicz ich obszary wielokątami sektorów. Inaczej odległa powierzchnia może błędnie zasłonić niższą część pomieszczenia.

### 4.6. Przykład kontrolny dla 1920 × 1080

Dla poziomego FOV 90° otrzymujemy f = 960 px. Przy oku (4, 2, 1,6), zerowym obrocie i pochyleniu wyniki są następujące.

| Punkt | d [m] | sx [px] | sy [px] |
|---|---:|---:|---:|
| Lewy dolny róg drzwi (3, 6, 0) | 4 | 720 | 924 |
| Prawy górny róg drzwi (5, 6, 2,4) | 4 | 1200 | 348 |
| Stopy przeciwnika (4, 10, 0) | 8 | 960 | 732 |
| Czubek głowy (4, 10, 1,8) | 8 | 960 | 516 |
| Punkt na osi wzroku (4, 10, 1,6) | 8 | 960 | 540 |

Po otwarciu drzwi przeciwnik zajmuje 216 px wysokości. Przy pochyleniu +15° horyzont przesuwa się do około 797,23 px. W rozdziale 18 znajduje się samodzielny test matematyki.

## 5. Format poziomu, ruch i zapytania przestrzenne

### 5.1. Plik wzorcowy poziomu

Przykład stanowi zwarty format źródłowy. Kompilator rozwija obrys do odcinków, dodaje nadproże, boki osłony i jej wierzch. W obrysie nie ma odcinka przegradzającego światło drzwi.

```json
{
  "schemaVersion": 1,
  "id": "lab01",
  "unit": "m",
  "floor": { "z": 0, "material": "tile01" },
  "ceiling": { "z": 3.2, "material": "ceiling01" },
  "wallMaterial": "concrete01",
  "boundary": [[0,0],[8,0],[8,6],[5,6],[5,15],[3,15],[3,6],[0,6]],
  "closed": true,
  "doors": [
    { "id": "D1", "a": [3,6], "b": [5,6], "top": 2.4,
      "slide": "toB", "duration": 1.2, "material": "door01" }
  ],
  "covers": [
    { "id": "C1", "min": [4.25,8], "max": [4.85,8.45],
      "top": 1.1, "material": "crate01" }
  ],
  "player": { "xy": [4,2], "eye": 1.6, "yawDeg": 0 },
  "actors": [
    { "id": 1, "xy": [4,10], "yawDeg": 180, "rig": "guard01" }
  ],
  "lights": [
    { "id": "L1", "xy": [4,4], "z": 2.95, "radius": 6 }
  ]
}
```

Sprawdzaj typy i przedziały przez JSON Schema, następnie wykonaj testy geometrii. Indeksy obiektów muszą być trwałe między kompilacjami. Zmiana kolejności w tablicy nie może pomylić drzwi z zapisanym stanem innych drzwi.

### 5.2. Rysowanie mapy w Inkscape

Ustal `viewBox="0 0 800 1500"` i skalę 100 jednostek dokumentu na metr. Dla tego planu `worldX = svgX/100` i `worldY = (1500 − svgY)/100`. Punkt startowy gracza ma więc współrzędne (400, 1300) w pliku SVG.

1. Utwórz warstwy `boundary`, `doors`, `covers`, `spawns`, `lights`, `navigation` i `notes`.
2. Obrys rysuj jako zamkniętą łamaną. Drzwi rysuj od punktu A do B, zachowując kierunek ruchu. Prostokąty określają podstawy osłon.
3. Powiąż trwałe identyfikatory elementów z parametrami w pliku towarzyszącym `lab01.meta.json`. Wysokości i materiały zapisuj tam jawnie.
4. Podczas importu zastosuj transformacje elementów i rodziców przed zmianą jednostek. Uwzględnij początek `viewBox`. Warstwa `notes` nie trafia do kompilacji.
5. Krzywe ściany podziel adaptacyjnie na odcinki z maksymalną odchyłką np. 5 mm. Używaj dokładnie tych samych odcinków do projekcji i kolizji.
6. Zgłoś krawędzie krótsze niż 1 mm, samoprzecięcia, otwarty obrys, brak materiału, niewłaściwe wysokości i punkt startu nachodzący na przeszkodę.
7. Wygeneruj mapę kontrolną z numerami odcinków, zaznaczoną stroną materiału i prześwitem drzwi. Porównaj wynik importu ze wzorcem JSON przed podłączeniem edytora do właściwej gry.

### 5.3. Wspólna funkcja przecięcia z odcinkiem

Rzut promienia na plan to `Oxy + t · Dxy`. Odcinek od A do B ma postać `A + s · V`, gdzie `V = B − A`. Dla `cross(a,b) = ax · by − ay · bx` wykonaj

```text
den = cross(Dxy, V)
t   = cross(A - Oxy, V) / den
s   = cross(A - Oxy, Dxy) / den
z   = O.z + t · D.z
```

- Dla prawie zerowego mianownika obsłuż równoległość przed dzieleniem. Przy współliniowości z nieprzezroczystą barierą przyjmij najbliższy dopuszczalny punkt wspólnego zakresu lub jawnie odsuń początek zapytania od własnej powierzchni.
- Kandydat wymaga dodatniego t z dozwolonego zakresu, s w [0, 1] oraz z w [z0, z1]. Granice porównuj z małą tolerancją liczbową.
- Dla wspólnego wierzchołka odcinków scal równoważne trafienia. Przy remisie wybierz powierzchnię blokującą, następnie stały identyfikator.
- Pionowy promień z zerowym `Dxy` sprawdza wyłącznie odpowiednie powierzchnie poziome i szczególne przypadki kontaktu.
- Wprowadź oddzielne maski `MOVE`, `SIGHT`, `SHOT`, `USE` i `LIGHT`. Szyba może blokować ruch i przepuszczać światło. Każdy materiał ma zadeklarowany zestaw masek.

Na małej mapie sprawdzaj wszystkie odcinki. Po uzyskaniu wzorca poprawności wprowadź regularną siatkę np. 2 × 2 m. Dla promienia odwiedzaj komórki w kolejności przecięć z ich granicami metodą DDA. W teście porównuj wynik z pełnym przeszukaniem na co najmniej 10 000 losowych promieni.

### 5.4. Kolizje postaci

Początkowy promień obszaru kolizji gracza wynosi 0,28 m, wysokość ciała 1,78 m, a wysokość po kucnięciu 1,16 m. Oko podczas kucania ma wysokość 1,02 m. Przejście do pozycji stojącej wymaga wolnej przestrzeni nad postacią.

1. Znormalizuj wektor ruchu na ukos do długości najwyżej 1. Wylicz ruch w osiach R oraz F0. Pochylenie kamery nie wpływa na szybkość marszu.
2. Dla przesunięcia w kroku symulacji utwórz prostokąt obejmujący start i koniec, powiększony o promień.
3. Wybierz odcinki nakładające się z tym prostokątem oraz pionowym zakresem ciała.
4. Sprowadź ruch okręgu do ruchu punktu względem odcinka powiększonego o promień. Sprawdź przecięcie z obiema prostymi odsuniętymi o promień i z okręgami na końcach odcinka.
5. Dla prostych zachowaj tylko kontakty należące do długości odcinka. Dla okręgów rozwiąż równanie kwadratowe. Wybierz najwcześniejszy kontakt w przedziale kroku, do którego ciało się zbliża.
6. Przesuń postać do kontaktu z marginesem np. 0,5 mm. Z reszty przesunięcia usuń składową skierowaną w ścianę przez `v' = v − min(0, dot(v,n)) · n`, gdzie n wskazuje od przeszkody do gracza.
7. Powtórz maksymalnie cztery razy. W ciasnym narożniku zatrzymaj ruch, jeśli kolejna iteracja nie daje postępu. Po wczytaniu błędnej pozycji rozwiąż początkowe nakładanie przed próbą ruchu.

**Test.** Przy prędkości 5 m/s i kroku 1/120 s postać przebywa około 4,17 cm na krok. Wymuś również jednorazowe przesunięcie o 2 m przez cienką ścianę. Algorytm ciągły ma zatrzymać postać po stronie startowej.

### 5.5. Drzwi i zgodność ich reprezentacji

Przy otwarciu p od 0 do 1 aktywny panel zajmuje odcinek od `A + p(B − A)` do B. Widoczna szerokość wynosi `2(1 − p)` m. Pełny panel wsuwa się za prawą ścianę. Część za ścianą pomijamy w rysowaniu i kolizji.

| p | Zajęte X [m] | Wolna szerokość [m] | Położenie środka gracza przy przekraczaniu Y = 6 |
|---:|---|---:|---|
| 0 | 3–5 | 0 | Przejście zablokowane |
| 0,25 | 3,5–5 | 0,50 | Przejście zablokowane przy średnicy 0,56 m |
| 0,50 | 4–5 | 1,00 | X od około 3,28 do 3,72 m |
| 0,75 | 4,5–5 | 1,50 | X od około 3,28 do 4,22 m |
| 1 | Brak panelu | 2,00 | X od około 3,28 do 4,72 m |

Pozostaw niewielki dodatkowy margines na tolerancję kolizji. Współrzędne tekstury panelu biegną od 0 do `1 − p` dla wersji przesuwanej do B. Dzięki temu tabliczka na drzwiach przesuwa się bez zmiany rozmiaru. Przy p = 1 wyłącz odcinek o zerowej długości. Jeśli zamykany panel przecina gracza lub przeciwnika, zatrzymaj mechanizm i ponownie otwórz drzwi.

## 6. Pętla gry, sterowanie i płynność kamery

### 6.1. Dwie częstotliwości pracy

Symulacja startuje z krokiem 1/120 s. Jeżeli profilowanie słabszego urządzenia wykaże problem, porównaj ją z krokiem 1/60 s. Obraz odświeżaj przez `requestAnimationFrame`. Stan widoczny między krokami obliczaj z dwóch ostatnich stanów symulacji.

```typescript
const dt = 1 / 120
const maxSteps = 8
let lastMs: number | undefined
let accumulator = 0
let tick = 0

function frame(nowMs: number) {
  const elapsed = lastMs === undefined ? 0 : (nowMs - lastMs) / 1000
  lastMs = nowMs
  const accepted = Math.min(Math.max(0, elapsed), 0.1)
  stats.droppedSeconds += Math.max(0, elapsed - accepted)
  accumulator += accepted
  let steps = 0

  while (accumulator >= dt && steps < maxSteps) {
    copyState(previous, current)
    const cmd = input.forTick(tick)
    step(current, cmd, dt)
    tick++
    accumulator -= dt
    steps++
  }
  if (accumulator >= dt) {
    const dropped = Math.floor(accumulator / dt) * dt
    stats.droppedSeconds += dropped
    accumulator -= dropped
  }
  const alpha = accumulator / dt
  render(interpolate(previous, current, alpha))
  requestAnimationFrame(frame)
}
```

To fragment integracyjny. Funkcje i obiekty aplikacji dostarcza silnik. Przed pierwszą klatką `previous` i `current` muszą opisywać identyczny stan. Zmiana mapy, teleportacja i wznowienie zerują akumulator i synchronizują obie kopie. Przy pominięciu czasu przesuń początek osi zdarzeń wejścia, aby polecenia nie czekały na odrzucone kroki.

**Zasady interpolacji**

- Pozycję mieszaj liniowo. Dla kąta poziomego stosuj `delta = atan2(sin(b−a), cos(b−a))`, następnie `a + alpha · delta`.
- Przechowuj narastającą drogę chodu. Obliczaj fazę dopiero po interpolacji drogi. Bezpośrednie mieszanie 0,99 i 0,01 dałoby błędne 0,50.
- Zdarzenia jednorazowe mają numer kroku i własny identyfikator. Dźwięk kroku lub upuszczenia magazynka odtwarzaj tylko raz.
- Interpolacja wprowadza opóźnienie około jednego kroku. W pierwszej wersji użyj tej samej kamery dla obrazu i strzału. Dodatkowe przyspieszenie reakcji myszy wdrażaj wraz z aktualizacją zapytań celownika.

### 6.2. Sterowanie

| Wejście | Działanie | Szczegół implementacyjny |
|---|---|---|
| Kliknięcie przycisku „Graj” | Przejęcie myszy i uruchomienie dźwięku | Obsłuż odmowę i wyświetl ponowną próbę. Kliknięcie startowe nie oddaje strzału |
| W, A, S, D | Ruch względem kierunku poziomego | Stan ciągły klawiszy, normalizacja przekątnej |
| Mysz | Obrót i pochylenie | Sumuj `movementX` oraz `movementY`, mnożenie przez czułość w radianach na jednostkę ruchu, bez dodatkowego mnożenia przez dt |
| Shift, Ctrl | Bieg i kucanie | Priorytet kucania przy obu klawiszach, sprawdzenie prześwitu |
| E | Użycie drzwi | Zdarzenie zbocza naciśnięcia, maksymalny zasięg 2 m od oka |
| LPM, PPM, R, F | Strzał, celowanie, przeładowanie, latarka | Osobne stany przytrzymania i naciśnięcia |
| Esc, utrata blokady lub ukrycie karty | Pauza | Wyczyść wejścia, wycisz grę, po powrocie poczekaj na wznowienie |

Zdarzenia porządkuj według czasu, a dla nagrania przypisz im numer kroku. Gdy w jednej klatce wykonuje się sześć kroków, ten sam ruch myszy ma trafić do symulacji tylko raz. Przy braku kroku zachowaj go w kolejce.

Dla otwartych drzwi utrzymuj osobny obszar interakcji na futrynie lub przycisku. Wycofany panel nie ma już aktywnego odcinka, więc nie dałoby się go zamknąć przez celowanie w sam panel.

### 6.3. Parametry ruchu i kamera

| Parametr | Punkt startowy | Sposób strojenia |
|---|---:|---|
| Marsz / bieg / kucanie | 2,0 / 4,8 / 1,1 m/s | Zmierz czas przejścia 6 m ze stałą prędkością |
| Przyspieszenie / opóźnienie | 14 / 20 m/s² | Sprawdź zmianę kierunku przy drzwiach |
| Oko stojąc / kucając | 1,60 / 1,02 m | Wysokość oka zawsze mieści się w ciele i pod przeszkodą |
| Pionowy ruch marszu | 0–0,018 m | Faza pochodzi z drogi, amplituda maleje do zera przy zatrzymaniu |
| Boczny ruch marszu | 0–0,012 m | Przy kontakcie ze ścianą ogranicz przesunięcie oka |
| Pełny cykl chodu | 1,40 m | Jeden cykl obejmuje kontakt obu stóp |
| Czułość początkowa | 0,002 rad/jednostkę | Suwak czułości i odwrócenie osi pionowej |

Przy cyklu o fazie q w [0,1) przyjmij `xBob = Ax · sin(2πq)` oraz `zBob = Az · sin(4πq + offset)`. Wyprowadź amplitudę z rzeczywistej prędkości po kolizjach. Wciśnięcie W przy ścianie nie powinno uruchamiać kołysania.

### 6.4. Bezwładność bez zależności od liczby klatek

Do przejścia wysokości, pozycji celowania i ruchu powrotnego broni zastosuj sprężynę tłumioną krytycznie. Dla stałego celu w trakcie kroku istnieje proste rozwiązanie analityczne. Zmienna ω ma jednostkę 1/s.

```typescript
function spring(x: number, v: number, goal: number, omega: number, dt: number) {
  const offset = x - goal
  const c = v + omega * offset
  const decay = Math.exp(-omega * dt)
  return {
    x: goal + (offset + c * dt) * decay,
    v: (v - omega * c * dt) * decay
  }
}
```

Zacznij od ω = 18 dla kucania i ω = 24 dla powrotu broni. Od impulsu strzału zwiększ prędkość v tylko raz. Nie nakładaj tłumienia na podstawowy obrót myszy. Udostępnij osobne ustawienia amplitudy kołysania, drgań, błysków i pola widzenia, w tym wyłączenie efektów ruchowych.

## 7. Produkcja fotorealistycznej grafiki w Inkscape

### 7.1. Przygotowanie obrazów koncepcyjnych

Na potrzeby pierwszej oceny wykonaj trzy prace. Jeden obraz całego wnętrza ustala klimat, jeden pokazuje materiał na wprost, a trzeci przedstawia tę samą postać pod kilkoma kątami. Zapisz skalę, stronę noszenia wyposażenia, kolory oraz kształt istotnych detali. Nie przenoś perspektywy całego kadru na pojedynczą ścianę.

**Przykładowy opis koncepcji pomieszczenia**

> Fotorealistyczne wnętrze przemysłowego laboratorium po godzinach. Kamera na wysokości 1,6 m, środek prostokątnego pomieszczenia, szerokość 8 m, sufit 3,2 m. Na osi dwumetrowe drzwi przesuwne prowadzące do wąskiego korytarza. Malowany beton, przetarta dolna część ścian, matowa podłoga w kwadratowych płytach, metalowa futryna i jedna oprawa świetlna. Naturalny kontrast, spójna skala przedmiotów, czytelne połączenia materiałów. Bez napisów, interfejsu i postaci.

**Przykładowy opis materiału**

> Płaski widok na wprost fragmentu ściany o wymiarach 2 × 2 m. Szary beton pokryty przygaszoną farbą mineralną, wżery, przytarcia i subtelne przebarwienia. Rozproszone neutralne światło bez kierunkowych cieni, brak perspektywy, brak przedmiotów na pierwszym planie. Powtarzalny układ na wszystkich krawędziach.

**Przykładowy opis postaci**

> Arkusz referencyjny jednej dorosłej postaci w grafitowym kombinezonie technicznym, z żółtą naszywką wyłącznie na lewym ramieniu i radiem przy prawym pasie. Pełna sylwetka, neutralna pozycja stojąca, pięty na wspólnej linii, identyczne proporcje, widok od przodu, trzy czwarte, z boku i od tyłu. Płaskie oświetlenie studyjne, dłonie widoczne, bez perspektywy szerokokątnej.

Wygenerowany arkusz może zmieniać proporcje, fałdy oraz położenie wyposażenia między ujęciami. Sprawdź to przed przerysowaniem. Przyjmij jeden wzorzec twarzy, długości kończyn i strony naszywki. Dla widoków przeciwnych dorysuj asymetryczne detale.

### 7.2. Dokument materiału i kolejność prac

1. Utwórz `concrete01.svg` z `viewBox="0 0 2048 2048"` dla próbki 2 × 2 m. Umieść referencję na zablokowanej warstwie roboczej. Usuń ją z pliku produkcyjnego przed eksportem.
2. Wyznacz 5–8 głównych plam barwnych i stref nierówności. Najpierw porównaj referencję i rysunek w miniaturze 128 px. Jeżeli materiał nie jest rozpoznawalny, popraw rozkład tonów.
3. Narysuj główne kontury krzywymi Béziera. Użyj możliwie niewielu węzłów na płynnych krzywiznach. Drobne otwory i odpryski grupuj w kilka powtarzalnych motywów.
4. Odwzoruj zmiany koloru farby przez gradienty liniowe, radialne i siatkowe. Miejsca o szczególnie trudnym wyglądzie eksportuj przez ten sam program, w którym je oceniono.
5. Oddziel trwałe zabrudzenia od cienia padającego z lampy. W albedo zachowaj kolory materiału. Cieniowanie kierunkowe obliczaj podczas renderowania.
6. Przygotuj osobne warstwy wysokości, chropowatości i emisji. Wykorzystaj wspólne kontury przez odwołania do kształtów wewnątrz pliku.
7. Dodaj rysy o konkretnej lokalizacji jako naklejki poziomu. W ten sposób gracz nie zobaczy identycznego pęknięcia co dwa metry.
8. Powiel próbkę w układzie 3 × 3. Sprawdź krawędzie na pełnej rozdzielczości i z oddalenia. Wzór wysokości także musi być ciągły, aby na łączeniu nie powstała fałszywa normalna.
9. Obejrzyj ścianę w silniku z 0,5 m, 2 m i 8 m, na wprost i pod ostrym kątem. Zmieniaj kierunek latarki. Zapisz porównanie ze wzorcem.

### 7.3. Umowa identyfikatorów i kanałów materiału

| ID grupy | Sposób interpretacji | Kontrola |
|---|---|---|
| `albedo` | Kolor bazowy sRGB | Bez cienia od ruchomych obiektów |
| `height` | Liniowa wartość wysokości, skala w milimetrach w metadanych | Neutralny poziom jawnie opisany, brak rozcięcia na szwie |
| `roughness` | 0 oznacza gładką, 1 mocno rozpraszającą powierzchnię | Zmiana szerokości refleksu po oświetleniu |
| `metallic` | Udział metalicznego podłoża | Oddziel odsłonięty metal od farby |
| `ao` | Lokalne przyciemnienie światła otoczenia | Nie wygaszaj nim całkowicie bezpośrednio oświetlonej powierzchni |
| `emission` | Maska świecenia i kolor źródła | Wyłączana niezależnie od albedo |
| `anchors` | Punkty montażowe, osie i znaczniki animacji | Trafiają do JSON, nie pojawiają się w obrazie |

Dla wysokości fizycznej h wyrażonej w metrach i odstępu próbek Δx, Δy w metrach wyprowadź gradient metodą różnic centralnych. Normalna lokalna to `normalize(−∂h/∂x, −∂h/∂y, 1)`. Uzgodnij znak składowej pionowej z osią V tekstury. Przesuń światło znad testowej wypukłości w dół. Jeśli wypukłość wygląda jak otwór, sprawdź orientację i skalę kanału.

### 7.4. Automatyczny eksport i pakowanie

Przykład polecenia dla pojedynczej grupy SVG w środowisku Bash. Wykonaj je w katalogu głównym projektu po utworzeniu odpowiedniego pliku źródłowego. Przed automatyzacją skontroluj dostępne opcje lokalnym `inkscape --help`.

```bash
mkdir -p build/baked
inkscape art/source/materials/concrete01.svg \
  --export-id=albedo --export-id-only --export-area-page \
  --export-width=2048 --export-background-opacity=0 \
  --export-filename=build/baked/concrete01-albedo.png
```

Eksport całej strony zachowuje identyczny punkt początkowy poszczególnych warstw. Przed przycięciem przez narzędzie pakujące zapisz pierwotny rozmiar, przesunięcie i punkt obrotu. Jeśli każda warstwa postaci zostanie przycięta do własnego prostokąta, brak tych danych wywoła drgania animacji.

**Przebieg kompilacji**

1. Zbierz identyfikatory źródeł, wersję programu, ustawienia eksportu i sumy kontrolne plików. Zmiana zależności unieważnia wynik powiązanego zadania.
2. W źródłach produkcyjnych odrzuć osadzone fotografie, skrypty i zależności od adresów zewnętrznych. Napisy zamień w kopii eksportowej na krzywe. Zachowaj edytowalne oryginały.
3. Sprawdź, czy każda wymagana warstwa daje niepusty eksport i czy wszystkie mapy tego samego materiału mają zgodny obszar.
4. Połącz np. AO, chropowatość i metaliczność odpowiednio w R, G i B. Małe elementy pakuj do atlasu z powieleniem pikseli brzegowych. Zacznij od 4–8 px zapasu i buduj oddzielne obramowania dla kolejnych poziomów mipmap.
5. Gdy małe obrazy zaczynają mieszać się na dalszych poziomach, ogranicz najwyższy poziom mipmap dla atlasu albo rozdziel zestawy na tekstury tablicowe o wspólnym rozmiarze warstw.
6. Zapisz manifest zawierający identyfikator, ścieżkę, rozmiar, przestrzeń barwną, prostokąt w atlasie, przesunięcie, punkt obrotu i hash. Zapisz go po ukończeniu wszystkich grafik.
7. Zbuduj podgląd porównawczy warstw i pamięci GPU. Przy drugim przebiegu bez zmian kompilator powinien ponownie wykorzystać gotowe wyniki.

### 7.5. Wybór rozdzielczości na podstawie odległości

Przy f = 960 px i odległości 0,5 m ściana ustawiona prostopadle do osi widoku zajmuje 1920 pikseli na metr. Tekstura 2048 px na 2 m dostarcza 1024 tekseli na metr, czyli około 1,88 piksela obrazu na jeden teksel. Przy odległości 2 m ten sam metr zajmie 480 px.

Stosuj materiał bazowy 2048 px i mniejszą, częściej powtarzaną mapę mikrodetalu. Szum przywiąż do współrzędnych powierzchni, aby nie pływał podczas ruchu. Powiększenie obrazu z pliku SVG wymaga ponownego eksportu w wyższej rozdzielczości, jeżeli w grze pozostała tylko tekstura.

### 7.6. Eksperyment z grafiką liczoną bezpośrednio z krzywych

Dla jednego rękawa przygotuj wersję z teksturą i siatką 2D oraz wersję z krzywymi. W drugim wariancie przekształć komendy do wspólnego zestawu segmentów sześciennych. Dziel krzywe, aż odchyłka od przybliżenia liniowego po projekcji spadnie poniżej 0,35 px. Rozwiąż otwory i reguły wypełnienia, następnie zastosuj teselację 2D.

Zachowaj wynik dla kolejnych klatek, dopóki skala lub deformacja nie przekracza przyjętego błędu. Porównaj czas CPU, liczbę wierzchołków, ostrość z bliska i stabilność przy powolnym oddalaniu. W razie wzrostu kosztu pozostaw krzywe analizowane w czasie gry tylko na istotnych krawędziach, np. przyrządach celowniczych.

## 8. Postać wielokierunkowa i ciągły obrót

### 8.1. Najpierw rozwiąż zmianę sylwetki

Najtrudniejszy przypadek występuje przy przejściu od widoku z przodu do profilu. Jedno ramię zaczyna zasłaniać tułów, drugie znika za nim. Pojawia się boczna powierzchnia nosa i zmienia położenie widocznego ucha. Mieszanie przezroczystości całych obrazów tworzy dwie twarze. Samo przesunięcie węzłów nie odtworzy niewidocznego fragmentu wyposażenia.

Zbuduj pierwszy wycinek obrotu dla kątów 0°, 22,5°, 45°, 67,5° i 90°. Najpierw opracuj czarne sylwetki, następnie przypisz częściom ciała różne kolory. Dopiero po sprawdzeniu konturu dodaj szczegółowe materiały.

| Próba | Zakres | Pytanie rozstrzygające |
|---|---|---|
| A | 5 widoków ćwiartki obrotu, 12 części | Czy można wiarygodnie schować dalsze ramię i odsłonić bok tułowia? |
| B | Pełny obrót, 8 uproszczonych kierunków co 45° | Czy oznaczenia lewo/prawo i przejście przez tył są poprawne? |
| C | 16 kierunków, 20–35 części, jeden cykl chodu | Czy w ruchu po okręgu widać przeskoki i poślizg stóp? |
| D | Dodatkowe kąty wyłącznie w trudnych zakresach | Czy nowy widok poprawił błąd na tyle, aby uzasadnić koszt pracy? |
| E | Widoki podwyższone i obniżone | Czy zmiana wysokości oka odsłania brakujące fragmenty barków, pasa i głowy? |

### 8.2. Układ pliku postaci

Przyjmij dla każdej pozy ten sam `viewBox="0 0 1600 2200"`. Punkt odniesienia pod stopami to (800, 2000), a czubek głowy w neutralnej pozycji ma Y = 200. Skala wynosi 1000 jednostek na metr. Postać ma 1,80 m wzrostu. Zapas obszaru roboczego wykorzystaj do ruchu rąk. Jeżeli broń wykracza poza ten prostokąt, rozszerz identycznie wszystkie widoki.

- `root` wyznacza odniesienie na podłodze. `pelvis` przemieszcza się względem niego.
- `torso`, `neck` i `head` odpowiadają za obrót tułowia oraz patrzenie w stronę celu.
- `upperArm.L`, `forearm.L`, `hand.L` oraz odpowiedniki `.R` określają strony anatomiczne postaci niezależnie od obserwatora.
- `thigh.L`, `shin.L`, `foot.L` i analogiczne elementy prawe sterują nogami.
- `gear.radio`, `gear.strap`, `cloth.sleeve.L` i `patch.L` są osobnymi elementami związanymi z kośćmi.
- `anchor.shoulder.L`, `anchor.elbow.L`, `anchor.grip.R` oraz `anchor.heel.L` opisują znaczniki kontrolne.
- `mask.face`, `mask.torso` i `mask.arm.L` rozstrzygają zasłonięcia oraz przypisanie stref trafienia.

Nie wycinaj rękawa dokładnie na granicy łokcia. Dorysuj zapas tekstury pod sąsiednią częścią. Zegnij kończynę do maksymalnego kąta i sprawdź, czy między fragmentami nie pojawia się przezroczysta szczelina.

### 8.3. Jak wyznaczyć kierunek widoku

Niech G oznacza pozycję oka, P położenie przeciwnika, a `Fa` i `Ra` jego poziome wersory przodu i prawej strony. Oblicz

```text
V = G.xy - P.xy
β = wrap2Pi(atan2(dot(V, Ra), dot(V, Fa)))
γ = atan2(G.z - zAnchor, length(V))
```

β = 0 oznacza widok z przodu. Przy β = 90° obserwator stoi po prawej stronie postaci, a przy 180° widzi jej plecy. Jako `zAnchor` przyjmij np. środek klatki piersiowej na wysokości 1,30 m. Zachowaj tę samą definicję podczas rysowania wszystkich widoków.

**Kluczowy test.** Obracanie głowy gracza bez przesuwania oka nie powinno zmieniać kierunku, z którego obserwuje on przeciwnika. Zmiana pochylenia kamery wpływa na rzut obrazu. Zmiana wysokości oka wpływa również na dobór widoku γ.

Dla równomiernego rozkładu ujęć stosuj

```typescript
function sampleViews(beta: number, count: number) {
  const tau = 2 * Math.PI
  const rem = beta % tau
  const wrapped = rem < 0 ? rem + tau : rem
  const k = wrapped * count / tau
  const i = Math.floor(k) % count
  return { i, j: (i + 1) % count, weight: k - Math.floor(k) }
}
```

Dla 16 kierunków przy 9° wynik to widoki 0 i 1 z wagą drugiego 0,40. Przy 359° wynik to widoki 15 i 0 z wagą drugiego około 0,95556. Dla nieregularnych kątów zastąp indeksowanie wyszukaniem dwóch sąsiednich wartości w posortowanej tablicy, dopisując pierwszy kąt powiększony o 360°.

### 8.4. Przeniesienie punktu ilustracji na ekran

Postać umieść na pionowej płaszczyźnie skierowanej do pozycji obserwatora. Dla wektora od oka do środka postaci przyjmij `N = normalize(P.xy − G.xy)` i `T = (N.y, −N.x)`. Gdy odległość pozioma jest bliska zeru, użyj ostatniego poprawnego kierunku i skoryguj kolizję.

Dla animowanego punktu ilustracji (ix, iy) wykonaj

```text
lateral = (ix - 800) / 1000
vertical = (2000 - iy) / 1000
point.xy = P.xy + lateral · T
point.z = P.bottom + vertical
```

Rzutuj wynik funkcją z rozdziału 4. Stosuj tę samą bazę przy sprawdzaniu celownika. Dzięki zależności T od pozycji oka kierunek płaszczyzny nie obraca się wskutek samego obrotu myszy.

To przybliżenie ma granice. Ręka wyciągnięta w stronę kamery nie ma pełnej głębokości względem klatki piersiowej. W pierwszej wersji przeprowadzaj przeciwnika przez środek otworu i sprawdzaj obrys ilustracji przy ścianach. Gdy test wykaże problem, wydziel broń i bliższą kończynę na osobne warstwy z niewielkim, kontrolowanym przesunięciem głębokości. Wtedy również trafienia muszą korzystać z tych przesunięć.

### 8.5. Dwa sposoby deformacji

**A. Zgodne ścieżki SVG**

1. Zduplikuj główną ścieżkę z widoku wzorcowego. Przesuwaj istniejące węzły, zachowując punkt startowy, zwrot obiegu i znaczenie węzłów.
2. Sprowadź komendy względne do bezwzględnych. Rozwiń skrócone komendy krzywych. Zachowaj też tę samą liczbę podścieżek, sposób ich zamknięcia i kolejność otworów.
3. Dwa odpowiadające sobie odcinki sześcienne mają po cztery punkty. Interpoluj pozycje końcowe i uchwyty `P = (1−w)P0 + wP1`.
4. Sprawdź wartości pośrednie w zakresie w od 0 do 1 z krokiem 0,05. Wykryj odwrócone fragmenty, samoprzecięcia, zmianę obiegu i zanik powierzchni.
5. Przyklej detale do tych samych współrzędnych lokalnych. Sama zgodność liczby węzłów nie gwarantuje, że punkt łokcia przechodzi w punkt łokcia.

**B. Teksturowane części z siatką 2D — zalecane dla szczegółowych ubrań i skóry**

1. Na barku, łokciu, nadgarstku i po obu stronach rękawa ustaw wspólne punkty kontrolne dla wszystkich widoków.
2. Zbuduj lokalną triangulację 2D w widoku wzorcowym. Użyj identycznych indeksów w widokach, między którymi nastąpi bezpośrednia deformacja.
3. Dla każdej pary ujęć przechowuj pozycje oraz dwa zestawy UV. Docelowy punkt powstaje przez interpolację odpowiadających sobie pozycji.
4. Próbkuj oba obrazy według ich własnych UV na już dopasowanym konturze. Mieszaj próbki w liniowej przestrzeni barw. Wyłącz mieszanie w rejonach zmiany widoczności i steruj nimi maską.
5. Dla dużego skrótu perspektywicznego dodaj widok pośredni lub osobną łatę materiału. Dopuszczone odwrócenie trójkąta musi być jawnie obsłużone jako zmiana reprezentacji.
6. Zapisz kontrolnie najmniejsze pole każdego trójkąta podczas animacji. Kolorem ostrzegawczym pokaż miejsca bliskie zapadnięciu.

Dla czterech zgodnych ujęć z dwóch poziomów wysokości i dwóch kątów poziomych stosuj `mix(mix(P00,P10,w), mix(P01,P11,w), v)`. Wagę v oblicz z rzeczywistego kąta γ i otaczających go poziomów. Poza zakresem ogranicz wagę do [0,1] i zarejestruj brak wymaganej perspektywy.

### 8.6. Zmiana kolejności warstw i ukrytych powierzchni

Przyjmij wyjściową kolejność od najdalszej części do najbliższej. Dla każdego przedziału kąta i rodzaju ruchu zdefiniuj odstępstwa. Części ręki z przodu i z tyłu tułowia można rozdzielić maskami wzdłuż wspólnego konturu.

| Sytuacja | Rozwiązanie | Czego szukać podczas testu |
|---|---|---|
| Dalsze ramię znika za plecami | Stopniowe przycięcie przez maskę tułowia | Przebijające palce i radio |
| Broń przechodzi przed tułowiem | Oddzielna kolejność dłoni, uchwytu i paska | Dłoń zasłaniająca cały mechanizm |
| Profil twarzy | Dorysowany boczny kontur i maska dalszego oka | Drugie oko na skroni, rozciągnięty nos |
| Nogi krzyżują się podczas chodu | Kolejność zależna od kierunku widoku i fazy | Nagła zamiana kolorów spodni |
| Wahanie wokół granicy przedziału | Mała histereza np. 1° dla decyzji dyskretnej | Migotanie bez zmiany miejsca obserwatora |

Zmianę porządku zaplanuj w miejscu, w którym dana część jest zasłonięta albo jej obrys pokrywa się z drugą częścią. Histereza dotyczy decyzji o kolejności. Interpolacja współrzędnych działa w sposób ciągły.

### 8.7. Jak ograniczyć liczbę rysunków

Pełny zestaw 16 kierunków i 5 wysokości daje 80 widoków jednego wyglądu. Przy 8 akcjach po 12 osobnych klatek powstałoby 7680 obrazów. Rozdziel wygląd od animacji.

- Najpierw narysuj widoki bazowe dla jednej wysokości. Przy pozycji stojącej i dystansie 2 m środek klatki jest obserwowany z kąta około +8,53°. Po kucnięciu z tego samego miejsca będzie to około −7,97°.
- Dodaj korekty barków, kołnierza, pasa, wierzchu butów i głowy dla widoku z góry i z dołu. Nie każda część wymaga pięciu rysunków.
- Przez pierwsze sesje zapisuj histogram β, γ i rozmiaru postaci w pikselach. Priorytet mają brakujące widoki w często obserwowanych dużych sylwetkach.
- Najpierw wykonaj procedurę dla jednej osoby. Drugą wersję kolorystyczną zaprojektuj przez maski materiału. Nowy krój ubrania wymaga ponownego testu deformacji.

## 9. Szkielet, chód i płynne zachowanie przeciwnika

### 9.1. Przepływ danych pojedynczej pozy

```mermaid
flowchart TD
    A["Przemieszczenie po kolizjach"] --> B["Faza cyklu i kontakty stóp"]
    C["Pozycja oka i kierunek postaci"] --> D["Widoki bazowe i kontur"]
    B --> E["Poza 2D i przejścia ruchu"]
    D --> E
    F["Celowanie i reakcja na trafienie"] --> E
    E --> G["Korekta dłoni i stóp przez IK"]
    G --> H["Deformacja i maski widoczności"]
    H --> I["Warstwy obrazu"]
    H --> J["Strefy trafienia"]
```

W projekcie występuje jeden wynik obliczenia pozy dla danego czasu. Renderer i test celownika korzystają z tych samych końcowych wierzchołków oraz kolejności warstw. Przechowuj numer pozy do sprawdzania zgodności.

### 9.2. Dane kości i przykładowy fragment metadanych

```json
{
  "id": "guard01",
  "unitsPerMeter": 1000,
  "origin": [800, 2000],
  "yawStepDeg": 22.5,
  "anchorHeight": 1.3,
  "bones": [
    { "id": "root", "parent": null, "pivot": [800,2000] },
    { "id": "pelvis", "parent": "root", "pivot": [800,1050] },
    { "id": "torso", "parent": "pelvis", "pivot": [800,940] },
    { "id": "upperArm.L", "parent": "torso", "pivot": [990,550] },
    { "id": "forearm.L", "parent": "upperArm.L", "pivot": [1040,850] }
  ],
  "clips": {
    "walk": { "cycleMeters": 1.4, "leftPlant": 0, "rightPlant": 0.5 }
  }
}
```

W tym fragmencie punkty spoczynkowe podano w układzie strony dla ujęcia przedniego. Importer ma przekształcić je do układów lokalnych rodziców dla każdego ujęcia. Sprawdź jednoznaczność rodzica, brak cykli, obecność kości odniesienia i sumę wag równą 1 z tolerancją 0,0001.

Dla punktu p siatki w pozycji spoczynkowej zastosuj macierze afiniczne 2D. Niech `Bi` oznacza transformację globalną kości w pozie bazowej, a `Mi` bieżącą transformację. Punkt po deformacji to `Σ wi · Mi · inverse(Bi) · p`. Dla rękawa zacznij od wpływu dwóch kości. Gdy łokieć traci objętość, dodaj ręcznie narysowaną korektę zależną od kąta zgięcia.

### 9.3. Cykl chodu powiązany z drogą

Obliczaj przyrost długości ruchu po rozwiązaniu kolizji. Przy pełnym cyklu długości L stosuj `q = fract(distanceWalked / L)`. Dla zmiennej długości cyklu bezpieczniej akumulować `phase += deltaDistance / Lcurrent` i pobierać część ułamkową przy próbkowaniu. Pozwala to uniknąć skoku fazy po przejściu z marszu do biegu.

| Faza | Lewa noga | Prawa noga | Tułów i ręce |
|---:|---|---|---|
| 0,000 | Kontakt pięty | Koniec odepchnięcia | Prawa ręka wysunięta |
| 0,125 | Przejęcie ciężaru | Początek przenoszenia | Lekkie obniżenie miednicy |
| 0,250 | Podparcie pod ciałem | Kolano przechodzi do przodu | Miednica wyżej, ręce mijają tułów |
| 0,375 | Pięta zaczyna się unosić | Przygotowanie lądowania | Tułów obraca się w drugą stronę |
| 0,500 | Koniec odepchnięcia | Kontakt pięty | Lewa ręka wysunięta |
| 0,625 | Początek przenoszenia | Przejęcie ciężaru | Lekkie obniżenie miednicy |
| 0,750 | Kolano przechodzi do przodu | Podparcie pod ciałem | Miednica wyżej |
| 0,875 | Przygotowanie lądowania | Pięta zaczyna się unosić | Powrót do początku cyklu |
| 1,000 | To samo co 0,000 | To samo co 0,000 | Zgodna pozycja i styczna krzywej |

Przy prędkości 2 m/s i L = 1,4 m cykl trwa 0,7 s. Kolejne kontakty stóp wypadają co 0,35 s. Dźwięki uruchamiaj przy przekroczeniu faz 0 i 0,5, również wtedy, gdy żadna próbka nie trafi dokładnie w te liczby.

Ruch do przodu w widoku frontalnym wymaga zmiany widocznej długości kończyn, wysokości buta i kolejności kolan. W profilu dominuje ruch poziomy. Przygotuj co najmniej trzy zestawy korekt cyklu dla przodu, boku i tyłu. Mieszaj je według β, zawsze przy tej samej fazie. Ruch bokiem dostaje osobny cykl zależny od kierunku prędkości względem tułowia.

### 9.4. Blokowanie stopy w świecie

1. W chwili kontaktu zapisz pozycję pięty na mapie XY i wysokość podłogi. Uwzględnij kierunek chodu, rozstaw nóg oraz przewidywane przemieszczenie do środka fazy podparcia.
2. W każdym obrazie rzutuj tę samą kotwicę świata przez bieżącą kamerę. Cel ekranowy przesuwa się naturalnie, gdy porusza się obserwator.
3. Przeprowadź promień przez uzyskany punkt ekranu i przetnij go z płaszczyzną ilustracji z rozdziału 8.4. Wyznacz punkt lokalny potrzebny do sterowania nogą. Przy bliskiej kamerze samo odjęcie pozycji postaci na planie pomija perspektywę.
4. Rozwiąż zadanie kinematyki odwrotnej dla biodra, kolana i kostki. Zachowaj stały kierunek zgięcia dobrany do widoku. W frontalnej pozie używaj skróconych długości wynikających z projekcji animowanej kończyny.
5. W fazie wybicia przenieś kontakt z pięty na palce. Wygaszaj wagę blokady przez kilka próbek krzywej, a następnie przejdź do przenoszenia nogi.
6. Jeśli cel jest nieosiągalny, najpierw skoryguj wysokość miednicy lub skróć następny krok. Nie rozciągaj dowolnie kości. Przy obrocie w miejscu wprowadź mały krok przestawny.

**Pomiar.** Porównuj ekranowe położenie punktu podparcia z bieżącą projekcją jego kotwicy. Dąż do błędu poniżej 2 px dla 95% próbek pełnego podparcia przy 1080p i dystansie 2–5 m. Osobno raportuj fazę przenoszenia nacisku na palce.

### 9.5. Dwuodcinkowa kinematyka odwrotna

Dla podstawy A, celu B i długości l1, l2 w tej samej jednostce lokalnej wyznacz

```text
v = B - A
e = normalize(v)
n = (-e.y, e.x)
d = clamp(length(v), abs(l1-l2) + ε, l1+l2 - ε)
x = (l1² - l2² + d²) / (2d)
y = sqrt(max(0, l1² - x²))
joint = A + e · x + sign · n · y
end = A + e · d
```

Gdy `length(v)` jest bliskie zeru, użyj kierunku z poprzedniej pozy. Długości zerowe są błędem danych. Znak ±1 określa stronę zgięcia i powinien zachować ciągłość przy pełnym wyproście. Dla l1 = l2 = 0,5 i d = 0,8 otrzymujemy x = 0,4 oraz y = 0,3.

### 9.6. Łączenie czynności

| Warstwa ruchu | Obszar | Reguła działania |
|---|---|---|
| Stanie, chód, bieg | Cały szkielet | Mieszanie przy zgodnej fazie podparcia, startowo 120–200 ms |
| Śledzenie celu | Klatka, szyja i głowa | Ograniczony zakres. Po jego przekroczeniu obróć stopy i miednicę |
| Oddychanie | Klatka i barki | Mała korekta dodawana do aktualnej pozy |
| Trzymanie wyposażenia | Ręce, dłonie i palce | Dłoń wiodąca prowadzi, druga ma cel na uchwycie |
| Reakcja na trafienie | Wybrany fragment ciała | Krótka korekta, bez skoku pozycji głównej |
| Upadek | Cała postać | Stopniowe przejęcie sterowania przez osobny klip, wyłączenie blokad |

Przy obliczeniach najpierw pobierz pozę podstawową, nałóż korekty, następnie wykonaj IK i korekty konturu. Każdy punkt ma jednego końcowego właściciela. Jeśli animacja przeładowania przejmuje lewą dłoń, zwykła blokada na uchwycie przestaje na nią wpływać.

### 9.7. Prosta sztuczna inteligencja do testów

- **Patrol.** Kolejne punkty w pokoju i korytarzu. Sprawdź promień ruchu przy futrynie. Dla pełnej mapy wystarczy graf przejść z kosztem otwarcia drzwi.
- **Zauważenie.** Co 100 ms sprawdź dystans, stożek widzenia oraz promienie do głowy i klatki gracza. Rozłóż kontrole wielu agentów na różne kroki.
- **Podejście.** Skręcaj z ograniczeniem prędkości kątowej i hamuj przed celem. Prędkość po rozwiązaniu kolizji napędza animację.
- **Utrata widoczności.** Zapamiętaj ostatnią widoczną pozycję. Przejdź do niej i sprawdź otoczenie. Unikaj śledzenia gracza za ścianą na podstawie jego bieżącej pozycji.
- **Reakcja.** Na zdarzenie trafienia odtwórz korektę, zachowując kontrolę położenia. Po zakończeniu wróć do poprzedniego stanu lub odtwórz upadek.
- **Tryb badawczy.** Umożliwiaj zamrożenie decyzji, wymuszenie fazy i kierunku. Pozwala to sprawdzić grafikę bez wpływu losowego zachowania.

## 10. Renderer WebGL2 i zasłanianie

### 10.1. Inicjalizacja

1. Utwórz kontekst `webgl2`, sprawdź wynik, rozmiar maksymalnej tekstury, dostępne jednostki tekstur i wymagania bufora głębokości. Przy braku obsługi wyświetl komunikat diagnostyczny.
2. Przygotuj główny bufor koloru sceny oraz głębokość `DEPTH_COMPONENT24`. Sprawdź kompletność framebufferów po utworzeniu i zmianie rozmiaru.
3. Zacznij od ścieżki LDR z liniowym buforem `RGBA8` i kontrolowaną jasnością. Wariant HDR uruchamiaj po potwierdzeniu obsługi renderowania do wybranego formatu, np. `RGBA16F`, oraz poprawnego mieszania warstw.
4. Zbuduj programy shaderów i bufory przed uruchomieniem trasy pomiarowej. Zapisuj komunikat kompilatora wraz z nazwą programu i numerowanym kodem.
5. Przygotuj jedną teksturę kontrolną dla brakujących materiałów i osobny ekran błędu dla niepoprawnego poziomu. Wariant publikacyjny nie powinien uruchamiać się z niekompletnym zestawem wymaganych grafik.

### 10.2. Kolejność rysowania jednej klatki

Przed rysowaniem aktualizujemy położenie środka sfery po uwzględnieniu ruchu, kucania i kołysania głowy. Wspólna migawka obejmuje stan oka, obiektów, drzwi i animacji. Z niej wynikają wszystkie kierunki, trafienia i widoczne maski.

| Zmiana od poprzedniej klatki | Co przeliczyć | Co można wykorzystać ponownie |
|---|---|---|
| Tylko obrót kamery | Zakres widocznych kierunków, projekcję i światło zależne od kamery | Kotwice i kierunki nieruchomych powierzchni względem świata |
| Przesunięcie środka sfery | Kierunki, odległości, zasłanianie oraz ujęcia postaci zależne od oka | Źródłowe ścieżki SVG, wzory i dane animacji |
| Zmiana pozy jednej postaci | Jej kontur, maski i zajmowany zakres kierunków | Geometrię niezmienionych elementów |
| Ruch panelu | Nowy zakres zasłonięcia oraz odsłonięte powierzchnie w sumie starego i nowego obszaru | Położenia stałych ścian |
| Zmiana oświetlenia | Oświetlenie materiałów i cienie | Położenie ilustracji na sferze |

W pierwszej wersji obraz świata jest składany na nowo w każdej klatce. Tabela wskazuje dane możliwe do ponownego użycia. Pamięć podręczną gotowych fragmentów obrazu wprowadzimy dopiero po pomiarach. Każdy obrót musi uwzględnić obiekty wchodzące do kadru spoza poprzedniego widoku.

| Kolejność | Operacja | Głębokość i mieszanie |
|---:|---|---|
| 1 | Aktualizacja widoków, transformacji i listy widocznych obiektów | CPU, bez odczytu obrazu z GPU |
| 2 | Kompozycja części postaci do przezroczystego bufora lokalnego | Kolejność malarska, premultiplikowana alfa, bez testu głębokości między częściami |
| 3 | Czyszczenie sceny, podłoga i sufit | Głębokość początkowa 1, zapis głębokości przebiegu powierzchni |
| 4 | Ściany, drzwi, wierzchy osłon i inne powierzchnie pełne | `LESS`, zapis głębokości, mieszanie wyłączone |
| 5 | Cienie kontaktowe i naklejki przypisane do powierzchni | Najlepiej w shaderze powierzchni. Przy oddzielnym przebiegu kontrola równej głębokości, bez zapisu |
| 6 | Postacie i obiekty o wyciętej sylwetce | Odrzucenie poza maską, test i zapis głębokości części zakrytej |
| 7 | Krawędzie półprzezroczyste, szyby, dym, iskry | Od dalszych do bliższych, test włączony, zapis głębokości wyłączony |
| 8 | Korekta barwy, wygładzenie i skalowanie świata | Odczyt gotowej sceny do innego celu renderowania |
| 9 | Ręce, broń i interfejs | Niezależny układ obrazu, pełna rozdzielczość HUD, końcowe kodowanie koloru |

W każdej operacji ustawiaj stan jawnie, zwłaszcza `depthMask`, test głębokości, `blendFunc`, `viewport` i cel renderowania. Nie próbkuj tej samej tekstury, do której aktualnie zapisujesz obraz.

### 10.3. Jak uniknąć prostokąta zasłaniającego tło

Najpierw złóż warstwy postaci do obrazu z przezroczystym tłem. Dla prostego prototypu odrzuć próbki o alfie poniżej 0,5, a pozostałe traktuj jako nieprzezroczyste. Dla obrazu z premultiplikowaną alfą odzyskaj właściwy kolor na akceptowanej krawędzi przed zapisaniem alfy 1.

Dla lepszej jakości rozdziel pełne pokrycie i miękką krawędź. Pierwszy przebieg przyjmuje wyłącznie próbki z alfą co najmniej 0,98 i zapisuje głębokość. Drugi przyjmuje wyłącznie pozostałe widoczne próbki, stosuje mieszanie i pomija zapis głębokości. Przetwarzaj je od tyłu do przodu. Nie zapisuj jednego fragmentu w obu przebiegach.

W lokalnym buforze przezroczystym przechowuj kolor liniowy przemnożony przez alfę. Użyj `blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`. Zwykłą grafikę PNG po zdekodowaniu do liniowego RGB przemnóż przez alfę dokładnie raz. Sprawdź ciemną postać na białym tle i jasną na czarnym. Obwódka zwykle oznacza niespójny sposób mieszania lub zanieczyszczenie próbek z atlasu.

### 10.4. Bufor lokalny postaci

- Zacznij od jednego bufora o wymiarach zależnych od ekranowego rozmiaru aktora, np. 256, 512 lub 1024 px dla dłuższej krawędzi. Zachowaj proporcje strony i stałe położenie kotwicy.
- Dla wielu postaci wydziel oddzielne obszary w atlasie roboczym albo odrębne bufory przydzielane z puli. Przechowuj je do końca wszystkich przebiegów, które korzystają z danego obrazu.
- Wariant podstawowy oblicza oświetlenie kierunkowe części podczas składania warstw. Późniejsze światło obejmujące całą sylwetkę może używać oddzielnej mapy normalnych lub prostszego mnożnika.
- Zachowaj osobną informację CPU o końcowych trójkątach, wycięciach i kolejności części na potrzeby zapytań celownika. Nie wykonuj `readPixels` w każdej klatce.
- W dalszym etapie badaj koszt bezpośredniego rysowania części na scenie. Przy wspólnej głębokości wielu warstw łatwo zgubić ramię lub błędnie zasłonić półprzezroczystość.

## 11. Światło, materiały i fotorealizm w ruchu

### 11.1. Minimalny model światła

Dla punktu powierzchni P, jednostkowej normalnej N i źródła S oblicz wektor L skierowany od powierzchni do lampy. Oznacz przez V kierunek do oka, a przez H jednostkowy wektor połówkowy. R to promień wpływu źródła, a r odległość od niego.

```text
falloff = max(0, 1 - (r/R)²)² / max(r², 0.04)
diffuse = max(dot(N,L), 0)
specular = max(dot(N,H), 0)^power
direct = lightColor · intensity · falloff · visibility
color = albedo · ambient · ao + emission
color += direct · (albedo · diffuse + specColor · specular)
```

To uproszczony model do strojenia wyglądu. Wyzeruj refleks przy świetle od tyłu. Zabezpiecz normalizację przy wektorach zerowych. Przy większej chropowatości zmniejsz wykładnik i intensywność refleksu. Dla pomalowanej blachy oddziel farbę od odsłoniętego metalu. Dopiero po ustabilizowaniu obrazu oceniaj potrzebę bardziej złożonego modelu odbić.

Dla ściany kierunek styczny prowadzi od A do B, a druga oś wskazuje kierunek rosnącego V. Osobno wyznacz normalną skierowaną do wnętrza. Dla postaci wykorzystaj poziomą oś ilustracji T, oś pionową i normalną skierowaną do obserwatora. Testuj, czy światło nieruchomej lampy pozostaje po tej samej stronie kostiumu podczas obchodzenia postaci.

### 11.2. Latarka

1. Środek wiązki powiąż z F kamery. Przy przesunięciu źródła w stronę dłoni sprawdzaj, czy nie wychodzi poza ścianę.
2. Dla jednostkowego kierunku od źródła do próbki oblicz cosinus kąta z osią latarki.
3. Przyjmij początkowo półkąt wewnętrzny 12° i zewnętrzny 22°. Mnożnik to `smoothstep(cos(22°), cos(12°), cosAngle)` po zamianie stopni na radiany w kodzie.
4. Pomnóż intensywność przez łagodny profil wiązki z ilustracji 2D i współczynnik widoczności. Dopasuj skalę profilu do odległości.
5. Dla latarki umieszczonej dokładnie w oku można w pierwszym prototypie oświetlać widoczne fragmenty bez osobnej mapy cieni. Po przesunięciu źródła trzeba osobno sprawdzić przeszkody.

### 11.3. Cienie i kontakt z podłożem

| Poziom | Implementacja | Ograniczenie |
|---|---|---|
| 1 | Miękka elipsa pod każdą stopą i przy podstawie ciężkich przedmiotów | Poprawia kontakt z podłogą, nie wyznacza cienia na ścianie |
| 2 | Statyczna mapa światła dla nieruchomych powierzchni, zbudowana z próbek i promieni do lamp | Oświetlenie zależne od drzwi trzeba przeliczać osobno |
| 3 | Mapa kątowa najbliższych pełnych przeszkód dla lampy na planie XY | Nie rozstrzyga prześwitu nad skrzynią ani pod nadprożem |
| 4 | Dla ważnych źródeł test promienia do próbki z uwzględnieniem wysokości lub dodatkowy przebieg głębokości z perspektywy lampy | Większy koszt, wymagany test przeciekania światła |

Nie uwzględniaj stałego cienia zamkniętego panelu w statycznej mapie oświetlenia otwartej sceny. Oświetlenie przechodzące przez drzwi potraktuj jako oddzielny składnik. W małej scenie wystarczy policzyć jego widoczność na siatce próbek po zmianie położenia panelu.

### 11.4. Spójność obrazu

- Dekoduj kolory z sRGB do przestrzeni liniowej dokładnie raz. Mapy normalnych, wysokości i chropowatości pozostają danymi liczbowymi. Koduj wynik do docelowej przestrzeni obrazu tylko raz.
- Używaj wspólnej palety i skali zabrudzeń dla całego pomieszczenia. Wielkość śruby i szerokość fug muszą być zgodne ze wzrostem przeciwnika.
- Przygotuj trzy warianty materiału dla ściany oraz naklejki lokalne. Zmieniaj przesunięcie mikrodetalu deterministycznie względem ID powierzchni.
- Zacznij od stałej ekspozycji. Mgłę uzależniaj od długości drogi do oka. Ziarno, rozmycie ruchu i głębię ostrości pozostaw wyłączone podczas testów konturu.
- Oceniaj materiał w nagraniu ruchu bocznego. Szukaj migotania fug, ślizgania się detalu, zmiany skali pęknięć, podwójnego światła i braku kontaktu stóp z podłożem.

## 12. Moduł FPS, ręce, celownik i dźwięk

### 12.1. Broń w pierwszej osobie

Przygotuj oddzielną ilustrację do widoku gracza. Utrzymuj ją w układzie o stałym punkcie odniesienia względem dolnej części kadru. Dla szerszych ekranów rozszerz marginesy, zachowując proporcje i położenie przyrządów celowniczych.

1. Wydziel tylną dłoń, korpus, ruchomą część mechanizmu, magazynek, przednią dłoń, pasek, refleksy i znaczniki chwytu.
2. Zacznij od pozycji neutralnej, lekkiego skrętu w lewo i w prawo oraz pozycji celowania. Rozszerzenie do dziewięciu widoków dla mikroobrotów uzależnij od jakości przejść.
3. Oblicz odchylenie po ruchu myszy ze sprężyny. Dla bliższych i dalszych elementów dobierz indywidualne przesunięcie. Położenie palców koryguj do tych samych uchwytów.
4. Podczas celowania zmniejsz kołysanie i ustaw znacznik celownika w centrum. Jeżeli zmieniasz FOV, aktualizuj też projekcję świata oraz promień zapytania.
5. Dla przeładowania przygotuj kluczowe pozy dłoni i magazynka. W chwili przejęcia magazynka przez dłoń przelicz transformację lokalną tak, by po zmianie rodzica pozycja ekranowa była identyczna.
6. Przy podejściu do ściany sprawdź krótki promień przed graczem i opuść ilustrację, aby ręce nie sprawiały wrażenia przenikania przez przeszkodę.

### 12.2. Zdarzenia rozgrywki i animacji

| Stan | Zdarzenie wejściowe | Jednorazowy efekt | Wyjście |
|---|---|---|---|
| Gotowość | Dozwolony strzał | Zapis wyniku zapytania, zmniejszenie licznika, impuls animacji | Krótki cykl powrotu |
| Powrót | Upłynięcie czasu | Wygaszenie błysku i powrót dłoni | Gotowość |
| Przeładowanie | R przy dostępnej rezerwie | Aktualizacja licznika na znaczniku włożenia magazynka | Poza gotowości |
| Brak amunicji | Próba strzału | Pojedynczy dźwięk, bez zapytania trafienia | Przeładowanie lub dalsze oczekiwanie |
| Pauza | Utrata sterowania | Zatrzymanie czasu akcji, wyczyszczenie wejścia | Powrót po świadomym wznowieniu |

Zdefiniuj semantykę przerwania przeładowania przed i po znaczniku aktualizacji licznika. Podczas szybkiej zmiany stanu zasób nie może zostać doliczony dwukrotnie. Wynik rozgrywki jest sterowany czasem symulacji. Ilustracja dostaje komunikat o wykonanym zdarzeniu.

### 12.3. Zgodność celownika z widoczną postacią

Dla lokalnej gry jednoosobowej przyjmij zasadę trafienia według ostatniej pokazanej klatki. Przy naciśnięciu przycisku zapisz numer obrazu i identyfikator polecenia. W tej samej chwili wykonaj zapytanie dla zachowanego stanu albo zabezpiecz ten stan do następnego kroku. W kroku symulacji sprawdź możliwość oddania strzału i zastosuj wynik tylko raz.

1. Odtwórz oko, kierunek, pozycję drzwi, przeszkód i pozy przeciwników z tej samej klatki. Dla środka obrazu kierunek promienia to F.
2. Znajdź najbliższą powierzchnię z maską `SHOT`, w tym wierzch osłony. Przechowuj jej parametr `tWorld`.
3. Dla każdego potencjalnego celu przetnij promień z jego pionową płaszczyzną. Przy N z rozdziału 8.4 wynik to `tActor = dot(P.xy − E.xy, N) / dot(D.xy, N)`. Odrzuć zerowy mianownik, wartości za kamerą i cele o `tActor >= tWorld` z tolerancją remisu.
4. W punkcie Q przecięcia oblicz `ix = 800 + 1000 · dot(Q.xy − P.xy, T)` oraz `iy = 2000 − 1000 · (Q.z − bottom)`.
5. Sprawdzaj części w kolejności od najbliższej. Dla punktu wewnątrz trójkąta oblicz współrzędne barycentryczne i właściwe UV. Użyj maski pokrycia z pamięci CPU, uwzględnij wycięcia, kierunek i próg akceptacji.
6. Jeżeli punkt wypada w prześwicie między ręką a tułowiem, kontynuuj badanie dalszych części i celów. Wybierz najbliższy zaakceptowany wynik.
7. Dla powtórki zapisz numer klatki, parametry promienia, wynik i identyfikator pozy. Przy testach niezależnych od liczby wyświetlanych klatek odtwarzaj zapisaną migawkę zapytania lub jego wynik. Sama lista naciśnięć może odwoływać się do innych obrazów.
8. W widoku diagnostycznym pokaż ostatni punkt świata, identyfikator części ciała, odległość i powód odrzucenia. Na półprzezroczystej krawędzi przyjmij jawny próg logiczny, np. pokrycie 0,5.

Przy osłonie ze sceny wzorcowej i celu na X = 4,6 m promień od oka do stóp celu ma przy Y = 8 m współrzędne X = 4,45 m i Z = 0,40 m. Trafia w osłonę. Promień do punktu głowy na Z = 1,70 m przebiega tam na Z = 1,675 m i przechodzi powyżej niej. Test wykonuj przy całkowicie otwartych drzwiach.

### 12.4. Audio i poczucie przestrzeni

- Utwórz lub wznów `AudioContext` po interakcji użytkownika. Przy braku zgody pozwól grać bez dźwięku.
- Przyjmij jedno odwzorowanie osi audio, np. `(x, z, −y)`. Stosuj je do pozycji, kierunku patrzenia, góry słuchacza i źródeł.
- Powiąż kroki z kontaktem stopy i rodzajem nawierzchni. Losuj niewielkie warianty dźwięku z ustalonym ziarnem.
- Dla ważnych źródeł badaj przeszkody między słuchaczem a źródłem. Po zamknięciu drzwi płynnie zmniejsz głośność i częstotliwość odcięcia filtra dolnoprzepustowego.
- Ustal limity jednoczesnych głosów oraz osobne poziomy dla otoczenia, akcji i interfejsu. Po pauzie nie odtwarzaj całej kolejki zaległych kroków.

## 13. Budżet wydajności i pamięci

### 13.1. Cele pomiarów

| Częstotliwość | Czas między klatkami | Zastosowanie |
|---:|---:|---|
| 30 Hz | 33,33 ms | Profil awaryjny i test niezależności ruchu od odświeżania |
| 60 Hz | 16,67 ms | Pierwszy cel na wskazanym komputerze odniesienia |
| 90 Hz | 11,11 ms | Dodatkowy test zapasu |
| 120 Hz | 8,33 ms | Cel po optymalizacji na szybkim komputerze |
| 144 Hz | 6,94 ms | Opcjonalny pomiar na odpowiednim monitorze |

Przed oceną wypełnij kartę sprzętu. Bez nazwy CPU, GPU, wersji sterownika, systemu, przeglądarki, rozdzielczości bufora i częstotliwości monitora wynik nie ma punktu odniesienia.

Dla 60 Hz przeznacz roboczo do 7 ms pracy CPU oraz do 12 ms GPU w 95. percentylu. CPU i GPU mogą przetwarzać różne klatki jednocześnie, więc ich czasy nie sumują się wprost. Osobno kontroluj odstępy prezentacji i opóźnienie wejścia.

| Składnik | Cel na klatkę | Pierwsze działanie po przekroczeniu |
|---|---:|---|
| CPU · wejście, symulacja, kolizje | 1,5 ms | Liczniki zapytań i redukcja liczby kandydatów |
| CPU · decyzje AI | 0,7 ms | Rozłożenie decyzji na kroki |
| CPU · pozy i IK | 2,0 ms | Mniej aktualizacji niewidocznych postaci |
| CPU · lista rysowania i wysyłka GPU | 2,0 ms | Grupowanie po materiale i ponowne użycie buforów |
| CPU · pozostałe | 0,8 ms | Analiza alokacji, zdarzeń i diagnostyki |
| GPU · otoczenie | 3,5 ms | Ograniczenie wielokrotnego rysowania tych samych pikseli |
| GPU · aktorzy | 3,0 ms | Mniejsze obszary kompozycji i niższe poziomy szczegółowości |
| GPU · oświetlenie i cienie | 3,0 ms | Ograniczenie liczby aktywnych źródeł i częstotliwości aktualizacji |
| GPU · końcowe efekty i interfejs | 2,5 ms | Zmniejszenie rozdzielczości efektów, scalenie przebiegów |

### 13.2. Jak mierzyć

1. Ustal stałą trasę 60 s po 10 s rozgrzewki. Wykonaj trzy powtórzenia z wyłączonymi narzędziami deweloperskimi oraz dodatkowy przebieg diagnostyczny z profilerem.
2. Zapisuj medianę, p95 i p99 czasu, maksymalny odstęp, liczbę przerw powyżej 33,3 ms, pominięty czas symulacji i liczbę rzeczywiście pokazanych klatek.
3. Dla CPU stosuj `performance.now()` wokół całych bloków. Zbyt szczegółowe znaczniki mogą same zmieniać wynik.
4. Dla GPU wykryj `EXT_disjoint_timer_query_webgl2`. Odbieraj dostępne wyniki asynchronicznie po kolejnych klatkach. Odrzucaj odczyty z okresu przerwania pomiaru GPU. Przy braku rozszerzenia wpisz „brak pomiaru GPU”.
5. Porównuj 1, 4 i 12 postaci, scenę z lampą i bez niej oraz rozdzielczości 720p i 1080p. Jeśli zmiana liczby pikseli silnie wpływa na wynik, zacznij od shaderów i wielokrotnego pokrycia ekranu.
6. Zapisuj liczbę wywołań rysowania, zmian materiału, wierzchołków, aktywnych świateł, przetworzonych masek i bajtów przesłanych do GPU.
7. Dla profilu 60 Hz przyjmij roboczo minimum 59 pokazanych klatek na sekundę w średniej z trasy, p95 odstępów ≤ 18 ms, p99 ≤ 25 ms i zero pominiętego czasu symulacji. Raportuj przerwy systemowe oddzielnie. Pomiary w trybie ukrytej karty są nieważne.

### 13.3. Rozmiar zasobów

Dla nieskompresowanej tekstury o wymiarach W × H i B bajtach na piksel podstawowy koszt to `W · H · B`. Pełny łańcuch mipmap dla dużej kwadratowej tekstury zwiększa go w przybliżeniu do 4/3. Jednostka MiB oznacza 1 048 576 bajtów.

| Zasób | Koszt bez mipmap | Z pełnym łańcuchem w przybliżeniu |
|---|---:|---:|
| RGBA8 1024 × 1024 | 4 MiB | 5,33 MiB |
| RGBA8 2048 × 2048 | 16 MiB | 21,33 MiB |
| RGBA8 4096 × 4096 | 64 MiB | 85,33 MiB |
| 16 pełnych widoków RGBA8 1024 × 2048 | 128 MiB | 170,67 MiB |
| 80 pełnych widoków RGBA8 1024 × 2048 | 640 MiB | 853,33 MiB |
| Jeden bufor RGBA8 1920 × 1080 | 7,91 MiB | W prototypie bez mipmap |

Rozmiar skompresowanego pliku PNG w sieci nie określa zajętości tekstury po przesłaniu do GPU. Powyższe wyliczenie pomija wyrównanie pamięci, dodatkowe kopie sterownika, bufory głębokości i kopie CPU. Nie licz na jednoczesne trzymanie pełnych 80 ujęć na urządzeniu o ograniczonej pamięci.

**Robocza granica dla małej sceny** to 192 MiB oszacowanych aktywnych zasobów GPU w profilu podstawowym. Przykładowy podział to 64 MiB otoczenia, 64 MiB postaci i broni, 32 MiB buforów oraz 32 MiB zapasu. Po przekroczeniu granicy sprawdź przede wszystkim puste marginesy atlasów, rozmiar normalnych i nieużywane ujęcia.

### 13.4. Poziomy szczegółowości zależne od obrazu

| Wysokość postaci na ekranie | Wariant animacji |
|---:|---|
| Ponad 450 px | Pełny rig, lokalne korekty konturu, IK, detale dłoni i twarzy |
| 180–450 px | Główne kończyny, IK stóp i ograniczone korekty ubrania |
| 70–180 px | Zredukowany rig, rzadsza aktualizacja połączona z interpolacją |
| Poniżej 70 px | Gotowe pozy wyeksportowane z tej samej animacji, uproszczone warstwy |

Dodaj ok. 10% histerezy progów i przejście przy tej samej fazie chodu. Przy nagłej zmianie skali utrzymaj poprzedni gotowy obraz do czasu dostępności kolejnego. Nie zatrzymuj symulacji przeciwnika poza kadrem. Zmiana poziomu grafiki nie powinna zmieniać szerokości kolizji ani wyniku testu trafień w środku widocznej sylwetki.

### 13.5. Kolejność optymalizacji

1. Usuń kosztowne alokacje w najczęstszych pętlach i synchroniczne odczyty GPU. Bufory liczbowe utrzymuj między klatkami.
2. Wyklucz niewidoczne sektory. Na początek wykorzystaj otwarte i zamknięte przejścia między pomieszczeniami z konserwatywnym marginesem widoku.
3. Grupuj ściany według materiału, ogranicz zbędne przezroczystości i kosztowne efekty pełnoekranowe.
4. Dopiero po klasyfikacji ograniczenia jako kosztu GPU włącz dynamiczną skalę obrazu świata. Zmniejszaj ją małymi krokami np. 1,00 → 0,90 → 0,80 → 0,70. Rozdzielczość interfejsu zostaje stała.
5. Przy przewadze kosztu CPU wprowadź Web Worker do niezależnego przygotowania danych. Przekazuj kompaktowe bufory i numer stanu. Wynik opóźniony nie może zastąpić nowszego.
6. WebAssembly rozważ dla stabilnego, zmierzonego fragmentu, np. wielu testów przecięć. Przed zmianą porównaj czas całej funkcji łącznie z przekazaniem danych.

## 14. Harmonogram wdrożenia i zależności

### 14.1. Etapy wykonawcze

Szacunki służą planowaniu jednej osoby znającej TypeScript i podstawy grafiki. Jedna osobodniówka oznacza dzień skupionej pracy. Zakresy uwzględniają grafikę roboczą i integrację. Dla harmonogramu przyjęto osiem godzin na dzień pracy. Pełną produkcję szczegółowych ilustracji należy wycenić osobno na podstawie próbki.

| Etap | Poprzedniki | Zakres i wynik do odebrania | Osobodni |
|---|---|---|---:|
| E0 | — | Repozytorium, testy, zegar, ekran WebGL2 i diagnostyka | 1–2 |
| E1 | E0 | Sfera kierunków, panel, baza kamery, przycinanie i test paralaksy | 2–4 |
| E2 | E1 | Mapa wzorcowa, powierzchnie poziome, nadproże, wspólna głębokość i podgląd 360° | 3–5 |
| E3 | E2 | Sterowanie, kolizje ciągłe, kucanie, drzwi i pierwsze przejście przez korytarz | 3–5 |
| E4 | E0 | Próba artystyczna w Inkscape, eksport materiału, kontrola warstw i manifest | 2–4 |
| E5 | E1, E4 | Osobny test obrotu sylwetki, maski, 5 ujęć ćwiartki i pełne 8 uproszczonych widoków | 4–8 |
| E6 | E5 | Kości 2D, osiem faz marszu, korekty rękawa, IK, pomiar poślizgu | 5–10 |
| E7 | E3, E6 | Postać w pokoju, bufor lokalny, zamiana warstw, zasłanianie przy drzwiach | 3–6 |
| E8 | E4, E7 | Materiały, oświetlenie, cienie kontaktowe i test latarki | 3–6 |
| E9 | E7 | Polecenia FPS, ilustracja broni, testy widocznych trafień, działanie AI i dźwięku | 4–8 |
| E10 | E8, E9 | Rozszerzenie do 16 kierunków roboczych, korekty wysokości według pomiarów, LOD | 4–9 |
| E11 | E10 | Testy powtórek, pamięci i stabilności, poprawki, wersja demonstracyjna na serwer statyczny | 3–6 |

W wersji 1.1 dodatkowy etap **E2S** po E2 obejmuje wzorcowe próbkowanie sfery, porównania z szybkim renderowaniem, dopracowanie podglądu F9 i próby szwu. Rezerwuję na niego orientacyjnie 2–4 osobodni. Wynik będzie wymagany przed integracją E7.

Pierwotne etapy E0–E11 obejmowały **37–73 osobodni** dla tak określonego zakresu technicznego. Przy 5 pełnych dniach w tygodniu daje to około 7,4–14,6 tygodnia. Po uwzględnieniu E2S zakres wynosi **39–77 osobodni**, czyli 7,8–15,4 tygodnia w tym samym modelu pracy. To szacunek pracochłonności dla programisty, bez deklaracji terminu wykonania przez asystenta. Nauka narzędzi, dodatkowe mechaniki i docelowa jakość fotorealistyczna mogą znacznie wydłużyć pracę. Jeśli projekt ma tylko zbadać iluzję przestrzeni, zatrzymaj pierwszą ocenę po E0–E5.

### 14.2. Co zrobić w pierwszych pięciu dniach

| Dzień | Zadania | Artefakt kontrolny |
|---:|---|---|
| 1 | Uruchom TypeScript, wyczyść ekran, dodaj licznik czasu i przycisk startu. Uruchom test z rozdziału 18 | Działające okno i wynik testów matematyki |
| 2 | Narysuj jedną ścianę z siatką 1 m. Dodaj obrót, pochylenie i podgląd d oraz UV | Zrzut z czterema współrzędnymi narożników |
| 3 | Dodaj obrys poziomu i otwór z nadprożem. Przesuń kamerę przez płaszczyznę ściany w trybie diagnostycznym | Zapis trasy bez znikającego narożnika |
| 4 | Uruchom przecięcie promienia z podłogą, sufitem i osłoną. Zweryfikuj wartości głębokości | Obraz kontrolny S1 i widok bufora głębokości |
| 5 | Ustaw płaską sylwetkę o wysokości 1,80 m za drzwiami i rozpocznij eksport jednej warstwy z Inkscape | Obraz sylwetki o wysokości 216 px na starcie po otwarciu drzwi |

To plan pierwszej iteracji w szybkim wariancie. Jeżeli przycinanie i głębokość nadal dają błędy, dokończ E1–E2 przed dodaniem animacji.

### 14.3. Wycena pracy nad ilustracjami

Przy opracowaniu pierwszych pięciu ujęć zmierz osobno czas konturu, dopasowania punktów, cieniowania, masek i sprawdzania ruchu. Koszt rozszerzenia oszacuj po obejrzeniu obrotu profilu oraz tyłu.

```text
T_art = T_wzorzec
      + liczba_dodatkowych_widoków · średni_czas_widoku
      + liczba_korekt · średni_czas_korekty
      + liczba_klipów · średni_czas_klipu
      + T_testów_i_poprawek
```

Przykład rachunkowy dla samej jednej postaci przy 8 godzinach na wzorzec, 15 ujęciach po 3 godziny, 12 korektach po 0,5 godziny, 4 klipach po 4 godziny oraz 10 godzinach kontroli daje 85 godzin. Są to założenia do zastąpienia pomiarem. Do kosztu technicznego dolicz tylko pracę wykraczającą poza już wykonane grafiki robocze.

### 14.4. Punkty decyzyjne

| Po etapie | Warunek kontynuacji | Działanie w razie problemu |
|---|---|---|
| E3 | Można przejść przez drzwi z poprawną perspektywą i bez przenikania | Zatrzymaj rozbudowę świata. Sprawdź wspólne współrzędne i stan panelu |
| E5 | Obrót ćwiartki działa bez znikania twarzy i podwójnego konturu | Dodaj lokalną maskę lub widok pośredni. Powtórz próbę na samej sylwetce |
| E7 | W jednej scenie stopy trzymają podłogę, a futryna poprawnie zasłania aktora | Oddziel błędy projekcji od błędów animacji przez zatrzymanie pozy |
| E9 | Można rozegrać krótkie spotkanie z przeciwnikiem i odtworzyć wynik strzału | Zarejestruj konkretną migawkę oraz porównaj maskę z obrazem |
| E11 | Docelowa konfiguracja przechodzi testy funkcjonalne i pomiary wydajności | Ogranicz profil jakości, zapisz rzeczywisty wynik i pozostałe rozbieżności |

## 15. Testy automatyczne i ocena jakości obrazu

### 15.1. Zestaw regresji

| ID | Próba | Kryterium odbioru |
|---|---|---|
| T01 | Baza kamery dla losowych kątów | Wersory długości 1, iloczyny skalarne różnych osi bliskie zeru, tolerancja 1e-9 dla CPU |
| T02 | Rzut punktu i odtworzenie z promienia i d | Błąd w testowej scenie poniżej 1e-6 m |
| T03 | Zadane wymiary otworu i postaci | Błąd CPU poniżej 1e-6 px, w obrazie dopuszczalny 1 px na krawędź |
| T04 | Płaszczyzna bliska, daleka i przecięcie panelu | Wartości głębokości 0 oraz 1, brak NaN, brak pełnoekranowego błędnego wielokąta |
| T05 | Rzutowane UV w narożniku i na przekątnej | Brak przesunięcia siatki kontrolnej przy obrocie |
| T06 | Ruch W i W+D przez 10 s w pustej przestrzeni | Jednakowa długość drogi z tolerancją 1 mm przy identycznym profilu przyspieszenia |
| T07 | Drzwi przy p = 0,25 oraz p = 0,50 | Odpowiednio blokada oraz przejście przy X = 3,50 m |
| T08 | Zamykanie na postaci i ruch przy narożniku | Brak uwięzienia, wypchnięcia na drugą stronę i trwałej penetracji ponad 1 mm |
| T09 | Pętla widoków −1°, 0°, 1°, 359°, 360° | Zgodne indeksy i wagi, brak nagłej zamiany stron |
| T10 | Interpolacja wszystkich sąsiednich par po 21 próbek | Brak nieplanowanego odwrócenia trójkątów i zaniku konturu |
| T11 | Stabilność kontaktu stopy na podłodze | p95 błędu do 2 px zgodnie z rozdziałem 9.4 |
| T12 | 30, 60, 120 i 144 Hz prezentacji tej samej sekwencji kroków | Zgodna pozycja końcowa i liczba zdarzeń. Porównuj stany po tej samej liczbie kroków |
| T13 | Tułów za osłoną, głowa nad osłoną, prześwit między rękami | Zgodność pierwszego trafienia z widocznością, bez trafienia w przezroczysty obszar |
| T14 | Wstrzymanie karty na 30 s i wznowienie | Brak przyspieszonego odtwarzania i starych zdarzeń klawiszy |
| T15 | Zmiana wymiarów i współczynnika pikseli urządzenia | Celownik w środku, brak zniekształcenia proporcji |
| T16 | Utrata i odtworzenie kontekstu graficznego | Odtworzone bufory i tekstury, jeden aktywny zegar gry |
| T17 | Dziesięciokrotne przeładowanie poziomu | Zwalnianie uchwytów i nasłuchów. Brak monotonicznego przyrostu liczby żywych zasobów |
| T18 | Uszkodzone SVG, brak kotwicy, zła mapa, zduplikowany identyfikator | Budowa przerwana z nazwą pliku, ID i opisem naruszenia |

### 15.1a. Testy dynamicznej sfery

| ID | Próba | Kryterium odbioru |
|---|---|---|
| T19 | Wstrzymaj animację i obróć kamerę o pełny obrót przy nieruchomym oku | Powrót tych samych identyfikatorów i konturów z tolerancją 1 px, bez zmiany strony postaci |
| T20 | Wykonaj krok z rozdziału 1.6 | Przesunięcia −120 i −60 px przy 1920 × 1080 i FOV 90°, tolerancja 1 px |
| T21 | Przesuń ilustrację przez szew ±180° w panoramie i w widoku FPS | Brak przerwy, zdublowanego trafienia i rozciągnięcia przez całą panoramę |
| T22 | Otwórz drzwi, zrób krok w bok, zamknij je i wróć | Dalszy obiekt pojawia się tylko w odsłoniętych kierunkach. Nie pozostaje ślad poprzedniego obrazu |
| T23 | Porównaj wybrane promienie wzorcowe z pikselami obrazu GPU przy różnych FOV i pochyleniach | Poza pasem 1 px przy krawędziach zgodny identyfikator i względny błąd odległości poniżej 0,1% dla sceny laboratoryjnej |
| T24 | Sprawdź zenit i nadir w podglądzie F9, niezależnie od limitu pochylenia w grze | Poprawny sufit lub podłoga, brak wartości nieokreślonych i szczelin |
| T25 | Podejdź do otworu na 4, 2 i 1 m, przejdź przez niego i obejrzyj się | Szerokości 480, 960 i 1920 px przy parametrach S1. Po przejściu drzwi widoczne za graczem |
| T26 | Kucnij za skrzynią, a następnie zmień tylko pochylenie kamery | Kucnięcie zmienia widoczność względem kotwicy w świecie. Samo pochylenie zmienia jej położenie w kadrze, bez zmiany zasłonięcia na tym samym promieniu świata |

### 15.2. Ocena animacji niezależna od gustu

1. W osobnej scenie ustaw kamerę w odległości 2 m. Zatrzymaj czas animacji i wykonaj pełne okrążenie co 1°. Zapisz 360 masek dla pozy neutralnej oraz wybranych faz chodu.
2. Dla każdego kąta oblicz położenie kotwic, pole sylwetki, ramkę ograniczającą i zmianę konturu względem sąsiednich ujęć. Porównaj skok przy 359° → 0° ze zwykłymi skokami w środku przedziałów.
3. Zaznacz klatki, w których zmiana przekracza trzykrotność lokalnej mediany oraz minimalny próg szumu. Obejrzyj je ręcznie. Naturalne odsłonięcie ręki może również wywołać taki sygnał.
4. Powtórz dla stojącego i kucającego gracza oraz dystansów 1, 2 i 5 m w scenie o wystarczającym obszarze. Sprawdź też obrót kamery bez ruchu oka.
5. Nagraj marsz z przodu, z boku i po przekątnej, a następnie odtwarzaj w tempie 100% oraz 25%. Szczególną uwagę zwróć na styki dłoni, ruch pięty i łokcia.
6. Przygotuj zestaw kadrów przy identycznym oświetleniu. Poproś oceniających o wskazanie momentu, w którym postać zaczyna sprawiać wrażenie płaskiej. Zapisz dystans, kierunek, czas i przyczynę.

### 15.3. Testy wizualne w przeglądarce

Ustaw stały rozmiar bufora, ziarno losowe, pozycję oka, wartości oświetlenia i wskazany numer kroku. Po załadowaniu paczki czekaj na sygnał gotowości sceny. Porównuj osobno maski obiektów, głębokość oraz finalny kolor. Unikaj zatwierdzania nowego obrazu wzorcowego po każdym niepowodzeniu.

Na tym samym środowisku testowym rozpocznij od dopuszczalnej różnicy 3/255 na kanał poza pasem antyaliasingu oraz 0,5% wykrytych odmiennych pikseli. Progi skalibruj na powtarzanych obrazach niezmienionego programu. Między sterownikami stosuj głównie miary położenia, obszaru sylwetki i relacji zasłaniania.

### 15.4. Przeglądarki i odzyskiwanie stanu

- Sprawdź przynajmniej dwie rodziny silników przeglądarek na komputerze. Dodaj WebKit i rzeczywisty sprzęt Apple, jeśli będzie to platforma docelowa.
- Przy zdarzeniu `webglcontextlost` wywołaj `preventDefault()`, wstrzymaj wysyłkę poleceń, zachowaj dane świata i wyświetl informację o przerwie.
- Przy `webglcontextrestored` odbuduj programy, tekstury, bufory, cele renderowania i stan urządzenia. Przywróć poprawny rozmiar, wyzeruj zegar prezentacji i uruchom jedną pętlę.
- W środowisku testowym użyj rozszerzenia `WEBGL_lose_context`, gdy jest dostępne. W razie braku odtworzenia kontekstu zaoferuj ponowne załadowanie poziomu.
- Urządzenia dotykowe wymagają oddzielnego sterowania i profilu wydajności. Wersja komputerowa nie potwierdza jeszcze działania na telefonie.

## 16. Diagnostyka, ryzyka i publikacja

### 16.1. Widoki diagnostyczne

| Tryb | Dane na ekranie | Zastosowanie |
|---|---|---|
| F1 | Czas CPU/GPU, p95, liczba kroków, skala obrazu, pamięć atlasów | Spadki wydajności |
| F2 | Plan XY, stożek widzenia, promienie i normalne kontaktów | Kolizje i przenikanie światła |
| F3 | Głębokość liniowa `d = B / (A + 1 − 2 · depth01)` | Błędy zasłaniania oraz przycinania |
| F4 | UV, indeksy materiałów, skala i krawędzie atlasu | Szwy, obrócone tekstury i migracja detali |
| F5 | Kości 2D, wagi, punkty kontaktu, kąt β i γ, indeksy ujęć | Rozjeżdżanie się animacji |
| F6 | Widoczna maska i wynik trafienia, numer pozy i migawki | Rozbieżność między celownikiem i rysunkiem |
| F7 | Zatrzymanie czasu, krok naprzód, powrót do zapisanego stanu | Powtarzalne błędy ruchu |
| F8 | Albedo, normalne, AO, oświetlenie i emisja osobno | Błędy materiałów i przestrzeni barwnych |

W trybie F9 dostępne będzie rozwinięcie sfery opisane w rozdziale 4.0. Pomiary 60 Hz wykonujemy z wyłączonym podglądem diagnostycznym.

W razie konfliktu z funkcjami przeglądarki udostępnij te same tryby w panelu HTML. W wydaniu użytkowym wyłącz kosztowne rejestrowanie diagnostyki.

### 16.2. Tabela objawów

| Objaw | Najbardziej prawdopodobna przyczyna | Pierwsza próba naprawy |
|---|---|---|
| Korytarz rozszerza się przy krawędzi jak łuk | Odległość radialna użyta zamiast d | Porównaj głębokość wszystkich punktów ściany prostopadłej do osi kamery |
| Na przekątnej ściany jest załamanie | UV interpolowane bez korekcji perspektywy | Sprawdź czwartą składową `gl_Position` |
| Ściana znika, kiedy gracz podchodzi blisko | Odrzucenie całego panelu przez jeden wierzchołek | Oddaj przycinanie do GPU, sprawdź regułę odrzucania |
| Postać obraca się podczas ruchu samej myszy | β zależy od obrotu kamery | Wyznacz kąt z rzeczywistych pozycji oka i postaci |
| Postać zmienia rozmiar przy przejściu między widokami | Inne obszary eksportu lub różne punkty bazowe | Nałóż referencyjne pięty, miednicę i czubek głowy |
| Widać dwie twarze | Mieszanie obrazów przed wyrównaniem elementów | Wspólna deformacja, osobne maski oczu i profilu |
| Stopa przesuwa się w fazie oparcia | Faza chodu z czasu lub utrata kotwicy | Zmierz drogę po kolizjach i błąd projekcji pięty |
| Drzwi są otwarte, ale zatrzymują postać | Kolizja wykorzystuje pełny odcinek lub nie ma prześwitu na średnicę | Pokaż aktywne końce i promień na planie |
| Celownik trafia przez futrynę | Inna migawka ruchu lub niespójny parametr promienia | Wyświetl wartości `tWorld` i `tActor` tej samej klatki |
| Obraz staje na ułamek sekundy przy pierwszym obrocie | Dodatkowe dekodowanie widoków lub kompilacja programu | Przygotuj sąsiednie ujęcia i programy przed wejściem na trasę |
| Cienie wyglądają na namalowane | Cienie kierunkowe wypalone w albedo | Obejrzyj samo albedo i oświetl powierzchnię z dwóch stron |

### 16.3. Budowa wersji demonstracyjnej

1. W czystym katalogu odtwórz zależności z blokady i wersję Inkscape. Uruchom walidację, budowę zasobów, kontrolę typów, testy i budowę produkcyjną.
2. Umieść w paczce wyłącznie wymagane zasoby wykonawcze. Nie dołączaj obrazów referencyjnych, plików roboczych ani nagrań testowych.
3. Publikuj na statycznym serwerze HTTPS, z poprawną ścieżką bazową również w podkatalogu. Zweryfikuj typy plików i nazwy z rozróżnianiem wielkości liter.
4. Najpierw udostępnij wersjonowane zasoby, później manifest i stronę wejściową. Stare paczki trzymaj do zakończenia sesji poprzedniej wersji. Unikaj długiego przechowywania w pamięci podręcznej niewersjonowanego manifestu.
5. Udostępnij ekran ładowania, komunikat o brakującym zasobie i możliwość spróbowania ponownie. Uaktywnij przycisk „Graj” po przygotowaniu co najmniej geometrii, podstawowych materiałów i pierwszych ujęć.
6. Sprawdź pierwsze uruchomienie z pustą pamięcią podręczną, kolejne uruchomienie, wolne połączenie oraz brak jednego opcjonalnego pliku.
7. Dołącz opis sterowania, ustawień, ograniczeń i autorstwa użytych zasobów. Oznacz wydanie numerem wersji, identyfikatorem kodu oraz sumą manifestu.

## 17. Lista odbiorowa pierwszej grywalnej wersji

Pola służą do odhaczania w trakcie przyszłej realizacji. Lista opisuje stan oczekiwany po implementacji.

### Świat i kamera

- [ ] Ruch oka zmienia paralaksę, a obrót w miejscu zmienia wyłącznie okno obserwacji statycznej sceny przy stałym oświetleniu.
- [ ] Podgląd sfery i widok FPS odtwarzają te same kierunki i zasłonięcia.
- [ ] Poziom można zbudować z danych wzorcowych oraz z planu SVG.
- [ ] Podłoga, ściany i sufit zachowują skalę podczas ruchu, obrotu i kucania.
- [ ] Gracz nie przechodzi przez narożniki, osłonę i zbyt wąski otwór.
- [ ] Drzwi mają spójne położenie wizualne, kolizję, wykrywanie wzroku i interakcję.
- [ ] Scena ma przełączany widok głębokości, UV i mapy kolizji.

### Grafika i przeciwnik

- [ ] Istnieje jeden pełny zestaw materiału wielokrotnego użytku i jeden detal lokalny.
- [ ] Zmiana źródła SVG odświeża odpowiednie wyniki kompilacji.
- [ ] Przeciwnika można obejść dookoła w obu kierunkach, obserwując asymetryczne wyposażenie.
- [ ] Postać potrafi stać, ruszyć, iść, zatrzymać się, obrócić i zareagować na trafienie.
- [ ] Ustalony próg poślizgu stopy jest spełniony na zapisanej trasie.
- [ ] Latarka reaguje na powierzchnię i nie oświetla widocznych fragmentów za pełną przeszkodą w testowanej konfiguracji.

### Rozgrywka i stabilność

- [ ] Oddanie strzału, przeładowanie i pauza nie dublują zdarzeń.
- [ ] Celownik rozróżnia widoczną część przeciwnika, prześwit w sylwetce i przeszkodę.
- [ ] Dźwięki kroków odpowiadają fazie ruchu, także przy zmianie liczby klatek.
- [ ] Po utracie fokusu i kontekstu graficznego można bezpiecznie wznowić sesję.
- [ ] Testy S1–S6 oraz T01–T26 mają zapisany wynik i wersję programu.
- [ ] Trzy przejazdy po trasie pomiarowej mają raport z konfiguracją urządzenia, czasami i zużyciem zasobów.
- [ ] Wydanie uruchamia się z czystej instalacji przeglądarki na serwerze statycznym.

**Decyzja o dalszym rozwoju.** Jeżeli zawodzi tylko obrót twarzy z bliska, popraw zestaw ujęć głowy. Jeżeli cała sylwetka traci wiarygodność przy przechodzeniu obok gracza, zacznij od zmiany sposobu projekcji warstw i minimalnego dystansu spotkania. Dopiero po usunięciu problemów z pierwszą postacią twórz kolejne zestawy wyposażenia i następne poziomy.

## 18. Samodzielny test matematyki w JavaScript

Poniższy blok można zapisać jako `check-projection.mjs` i uruchomić przez `node check-projection.mjs`. Korzysta wyłącznie ze standardowego modułu asercji. Stanowi wzorzec obliczeń dla przyszłych testów silnika. Testuje liczby i konwencje osi. Oczekiwany wynik to 34 813 udanych porównań liczbowych i dwie dodatkowe asercje dotyczące prześwitu drzwi. Nie otwiera okna WebGL i nie mierzy płynności gry.

```javascript
import assert from "node:assert/strict"

const W = 1920, H = 1080, near = 0.05, far = 64
const rad = x => Math.PI * x / 180
const f = W / (2 * Math.tan(rad(90) / 2))
const eye = [4, 2, 1.6]
const A = (far + near) / (far - near)
const B = 2 * far * near / (far - near)
const depth = d => 0.5 * (A - B/d) + 0.5
const dot = (a,b) => a.reduce((s,x,i) => s + x*b[i], 0)
const sub = (a,b) => a.map((x,i) => x-b[i])
const add = (a,b) => a.map((x,i) => x+b[i])
const mul = (a,k) => a.map(x => x*k)
let checks = 0

function eq(a,b,epsilon=1e-8) {
  assert.ok(Number.isFinite(a) && Math.abs(a-b) < epsilon,
            "Otrzymano " + a + ", oczekiwano " + b)
  checks++
}

function basis(yaw,pitch) {
  const horizontal = [Math.sin(yaw), Math.cos(yaw), 0]
  const R = [Math.cos(yaw), -Math.sin(yaw), 0]
  const Z = [0,0,1]
  const c = Math.cos(pitch), s = Math.sin(pitch)
  const F = add(mul(horizontal,c), mul(Z,s))
  const U = sub(mul(Z,c), mul(horizontal,s))
  return { R,F,U }
}

function project(p,{R,F,U}) {
  const v = sub(p,eye), d = dot(v,F)
  assert.ok(d >= near && d <= far)
  return [W/2 + f*dot(v,R)/d, H/2 - f*dot(v,U)/d, d]
}

function ray(x,y,{R,F,U}) {
  return add(F,add(mul(R,(x-W/2)/f),mul(U,(H/2-y)/f)))
}

const front = basis(0,0)
eq(f,960)
eq(depth(near),0)
eq(depth(far),1)
const cases = [
  [[3,6,0], [720,924,4]],
  [[5,6,2.4], [1200,348,4]],
  [[4,10,0], [960,732,8]],
  [[4,10,1.8], [960,516,8]],
  [[4,10,1.6], [960,540,8]]
]
for (const [p,expected] of cases) {
  project(p,front).forEach((value,i) => eq(value,expected[i]))
}
eq(project([4,10,1.6],basis(0,rad(15)))[1],797.23,0.01)
eq(project([12,2,1.6],basis(rad(90),0))[0],960)

for (let yaw = 0; yaw < 360; yaw += 5) {
  for (let pitch = -55; pitch <= 55; pitch += 5) {
    const cam = basis(rad(yaw),rad(pitch))
    const {R,F,U} = cam
    for (const axis of [R,F,U]) eq(dot(axis,axis),1)
    eq(dot(F,U),0)
    eq(dot(F,R),0)
    eq(dot(R,U),0)
    for (const [x,y,d] of [[100,260,0.2],[960,540,4],[1740,930,40]]) {
      const D = ray(x,y,cam)
      const point = add(eye,mul(D,d))
      const q = project(point,cam)
      eq(q[0],x)
      eq(q[1],y)
      eq(q[2],d)
      eq(dot(D,F),1)
      eq(B/(A+1-2*depth(d)),d)
    }
  }
}

function sampleViews(beta,count) {
  const tau = 2 * Math.PI
  const rem = beta % tau
  const wrapped = rem < 0 ? rem + tau : rem
  const k = wrapped * count / tau
  const i = Math.floor(k) % count
  return [i, (i+1) % count, k-Math.floor(k)]
}
for (const [angle,expected] of [
  [9,[0,1,0.4]], [359,[15,0,21.5/22.5]],
  [-1,[15,0,21.5/22.5]], [360,[0,1,0]]
]) {
  sampleViews(rad(angle),16).forEach((value,i) => eq(value,expected[i]))
}

const atCover = z => add(eye,mul(sub([4.6,10,z],eye),(8-2)/(10-2)))
eq(atCover(0)[0],4.45)
eq(atCover(0)[2],0.40)
eq(atCover(1.70)[2],1.675)
const canPass = p => 2*p > 2*0.28 + 0.001
assert.equal(canPass(0.25),false)
assert.equal(canPass(0.5),true)
const ikX = (0.5**2 - 0.5**2 + 0.8**2)/(2*0.8)
eq(ikX,0.4)
eq(Math.sqrt(0.5**2 - ikX**2),0.3)
console.log("OK. Liczba porównań liczbowych:",checks)
```

W projekcie zastąp lokalne implementacje importami z modułów silnika, zachowując oczekiwane liczby. Dodaj osobne porównania z pikselami rzeczywiście wyrenderowanymi przez WebGL2. Test rzutowania i odwrotnej projekcji może przeoczyć błąd współdzielony przez obie funkcje, dlatego zestaw zawiera również niezależne wartości kontrolne.

## 19. Dokumentacja techniczna do implementacji

Poniższe odnośniki dotyczą wykorzystywanych mechanizmów. Projekt poziomu, rozdział odpowiedzialności, orientacyjne czasy, budżety, tolerancje testów i parametry ruchu są propozycjami dla tego silnika.

| Zakres | Materiał źródłowy | Co sprawdzić w trakcie pracy |
|---|---|---|
| Projekcja i GPU | [Khronos — WebGL 2.0 Specification](https://registry.khronos.org/webgl/specs/latest/2.0/) | Format danych, zasoby, stan urządzenia i zachowanie interfejsu |
| Czas klatki | [MDN — requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) oraz [Glenn Fiedler — Fix Your Timestep!](https://gafferongames.com/post/fix_your_timestep/) | Znacznik czasu, akumulator i interpolacja |
| Wejście i pauza | [MDN — Pointer Lock](https://developer.mozilla.org/en-US/docs/Web/API/Pointer_Lock_API) oraz [Page Visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API) | Przejęcie myszy i zmiana widoczności karty |
| SVG | [W3C — Paths](https://www.w3.org/TR/SVG2/paths.html) oraz [Coordinate Systems](https://www.w3.org/TR/SVG2/coords.html) | Zgodność komend ścieżek, jednostki i transformacje |
| Inkscape | [Podręcznik poleceń Inkscape](https://manpages.debian.org/bookworm/inkscape/inkscape.1.en.html) | Eksport grupy według ID, powierzchni strony i rozmiaru. Porównaj z lokalną wersją |
| Tekstury i testy fragmentów | [MDN — texImage2D](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/texImage2D), [depthFunc](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/depthFunc) i [blendFunc](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/blendFunc) | Formaty, porównanie głębokości oraz współczynniki mieszania |
| Stabilność i wydajność | [MDN — WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices), [pomiar GPU](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query) oraz [utrata kontekstu](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextlost_event) | Unikanie blokad, rozszerzenia opcjonalne i odzyskiwanie stanu |
| Audio | [MDN — Web Audio API best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices) | Aktywacja dźwięku po działaniu użytkownika i ustawienia głośności |
