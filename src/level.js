export const CHAPTERS = [
  {
    x: 0,
    name: "Над городом",
    number: "I",
    description: "Каждая дорога начинается с маленького шага.",
  },
  {
    x: 2640,
    name: "Мост между мирами",
    number: "II",
    description: "Иногда достаточно тихонько позвать.",
  },
  {
    x: 5050,
    name: "Лес, который помнит",
    number: "III",
    description: "В темноте ты никогда не один.",
  },
  {
    x: 8580,
    name: "Отражения в канале",
    number: "IV",
    description: "У воды тоже есть память о звёздах.",
  },
  {
    x: 11200,
    name: "Забытый сад",
    number: "V",
    description: "Даже за разбитым стеклом растёт жизнь.",
  },
  {
    x: 14000,
    name: "Сердце горы",
    number: "VI",
    description: "В глубине камня дремлет тихий свет.",
  },
  {
    x: 16600,
    name: "Ближе к звёздам",
    number: "VII",
    description: "С высоты легче увидеть своё окно.",
  },
  {
    x: 18980,
    name: "Тёплое окно",
    number: "VIII",
    description: "Знакомые крыши. Немного другой ты.",
  },
];
export const REGIONS = ["city", "bridge", "forest", "canal", "garden", "cave", "observatory", "home"];

// Every scene shares the same spatial crossfade, including sky, scenery and audio.
export function regionWeights(x) {
  const weights = Object.fromEntries(REGIONS.map((key) => [key, 0]));
  for (let i = 1; i < CHAPTERS.length; i++) {
    const center = CHAPTERS[i].x;
    const width = i === 2 ? 750 : 540;
    if (x < center - width) {
      weights[REGIONS[i - 1]] = 1;
      return weights;
    }
    if (x < center + width) {
      const t = Math.max(0, Math.min(1, (x - center + width) / (width * 2)));
      const blend = t * t * (3 - 2 * t);
      weights[REGIONS[i - 1]] = 1 - blend;
      weights[REGIONS[i]] = blend;
      return weights;
    }
  }
  weights.home = 1;
  return weights;
}
export function createLevel() {
  const data = [
    [0, 760, 552, "roof"],
    [845, 520, 510, "roof"],
    [1460, 540, 548, "roof"],
    [2100, 490, 490, "roof"],
    [2690, 440, 530, "stone"],
    [3130, 330, 530, "bridge", "bell"],
    [3460, 450, 530, "stone"],
    [4010, 430, 478, "stone"],
    [4545, 510, 532, "stone"],
    [5160, 700, 560, "earth"],
    [5950, 390, 500, "earth"],
    [6440, 450, 548, "earth"],
    [6890, 330, 548, "wood", "tree"],
    [7220, 190, 490, "wood"],
    [7515, 650, 540, "earth"],
    [8270, 350, 500, "stone"],
    [8720, 530, 550, "stone"],
    [9350, 480, 510, "wood"],
    [9930, 510, 550, "stone"],
    [10550, 550, 505, "stone"],
    [11200, 610, 550, "stone"],
    [11910, 490, 505, "wood"],
    [12500, 600, 550, "earth"],
    [13200, 700, 510, "stone"],
    [14000, 510, 550, "rock"],
    [14610, 480, 500, "rock"],
    [15190, 600, 550, "rock"],
    [15890, 610, 510, "rock"],
    [16600, 540, 550, "stone"],
    [17240, 480, 505, "stone"],
    [17820, 520, 545, "wood"],
    [18440, 570, 500, "stone"],
    [19120, 500, 550, "roof"],
    [19720, 390, 495, "roof"],
    [20210, 520, 535, "roof"],
    [20830, 450, 485, "roof"],
    [21380, 900, 530, "roof"],
  ];
  const platforms = data.map(([x, w, y, type, requires], i) => ({
    id: i,
    x,
    w,
    y,
    type,
    requires,
  }));
  // Optional high paths reward exploration without blocking the main route.
  platforms.push({
    id: 100,
    x: 1100,
    w: 140,
    y: 422,
    type: "wood",
    optional: true,
  });
  platforms.push({
    id: 101,
    x: 5510,
    w: 180,
    y: 462,
    type: "wood",
    optional: true,
  });
  platforms.push({
    id: 102,
    x: 20420,
    w: 140,
    y: 450,
    type: "wood",
    optional: true,
  });
  for (const [id, x, w, y] of [
    [103, 9590, 150, 425],
    [104, 12130, 160, 423],
    [105, 15400, 180, 465],
    [106, 17460, 170, 423],
  ]) platforms.push({ id, x, w, y, type: id === 105 ? "rock" : "wood", optional: true });
  const memories = [
    [590, 502, "Первое тепло. Кто-то оставил окно открытым."],
    [1165, 382, "На этих крышах когда-то сушили звёзды."],
    [2380, 436, "Даже самый маленький шаг слышит город."],
    [3730, 474, "Старый мост помнит дорогу домой."],
    [5585, 416, "Лес узнаёт тебя по тихим шагам."],
    [6180, 446, "У каждого дерева есть свой сон."],
    [7680, 486, "Некоторые огоньки просто ждут компанию."],
    [20480, 404, "Ты несёшь с собой немного леса."],
    [21580, 474, "Теперь в городе на один огонёк больше."],
    [9660, 379, "Вода бережно хранит перевёрнутый город."],
    [10800, 451, "У причала всё ещё ждёт чья-то лодка."],
    [12200, 377, "Кто-то поливал эти цветы даже зимой."],
    [13520, 456, "Сад тянется к свету сквозь разбитую крышу."],
    [15480, 419, "Камень научился светиться, пока никто не видел."],
    [17540, 377, "Отсюда звёзды слышат твоё мурчание."],
  ].map(([x, y, text], id) => ({ id, x, y, text }));
  const interactions = [
    {
      id: "bell",
      x: 3000,
      y: 530,
      label: "Позвать старый мост",
      done: "Мост услышал тебя.",
      kind: "bell",
    },
    {
      id: "tree",
      x: 6740,
      y: 548,
      label: "Разбудить лесной фонарь",
      done: "Лес показывает дорогу.",
      kind: "lantern",
    },
    { id: "home", x: 21970, y: 530, label: "Вернуться домой", kind: "home" },
  ];
  const checkpoints = [
    { x: 180, y: 552 },
    { x: 2790, y: 530 },
    { x: 5270, y: 560 },
    { x: 19240, y: 550 },
    { x: 8840, y: 550 },
    { x: 11320, y: 550 },
    { x: 14120, y: 550 },
    { x: 16720, y: 550 },
  ];
  // Keep old checkpoint indices and memory IDs stable for existing saves.
  return { platforms, memories, interactions, checkpoints, end: 22220 };
}
export function biomeAt(x) {
  return regionWeights(x).forest;
}
