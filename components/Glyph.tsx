const paths = {
  spark: 'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3Z M19 2v6m-3-3h6',
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
  chart: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M16 8l-2 6-6 2 2-6Z',
  pair: 'M8 2Q8 10 2 11Q8 12 8 20Q9 12 15 11Q9 10 8 2ZM18 10Q18 15 14 16Q18 17 18 22Q19 17 22 16Q19 15 18 10Z',
  search: 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6M7 10h6m-3-3v6',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  scroll: 'M6 3h13a2 2 0 0 1 2 2v3h-4M6 3a2 2 0 0 0-2 2v11m13 3V5q0-2 2-2M2 16h11v3a2 2 0 0 0 4 0M2 16v3q0 2 2 2h11M8 8h5m-5 4h5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  prev: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  close: 'm6 6 12 12M6 18 18 6',
};
export type SymbolName = keyof typeof paths;
export default function Glyph({ name, size = 18 }: {name: SymbolName; size?: number}) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}
