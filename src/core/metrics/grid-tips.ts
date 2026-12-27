/// <reference lib="esnext" />
/** Tooltips of the sheet headers of one stock (Overview, Fundamentals, Dividends, History), by the English header: meaning, example, reading. Pure */
import type { Text } from './types';

const T = (en: string, ru: string): Text => ({ en, ru });
export type GridTip = { meaning: Text; example: Text; read: Text };
type Row = [meaningEn: string, meaningRu: string, exampleEn: string, exampleRu: string, readEn: string, readRu: string];

const ROWS: Record<string, Row> = {
  Section: ['The part of the overview the line belongs to', 'Часть обзора, к которой относится строка', 'Valuation holds P/E and P/S', 'в «Оценке» стоят P/E и P/S', 'Sort by it to keep related lines together', 'Сортируйте по ней, чтобы похожие строки стояли рядом'],
  Metric: ['What is measured', 'Что измеряется', 'P/E or Net margin', 'P/E или чистая маржа', 'Its full description is in the 📖 Guide', 'Полное описание - в 📖 Справке'],
  Value: ['The figure of this stock', 'Цифра этой акции', '15 on the line of P/E', '15 в строке P/E', 'A dash means there is no data', 'Прочерк - данных нет'],
  Kind: ['One payment or a whole year', 'Одна выплата или целый год', 'Payment is one dividend, Year is all of them together', 'Payment - один дивиденд, Year - все за год вместе', 'Compare years with years, not with payments', 'Сравнивайте годы с годами, а не с выплатами'],
  Period: ['The year or the day of the line', 'Год или день этой строки', '2025-12-31 is the year that ended that day', '2025-12-31 - год, который закончился в этот день', 'Newest first shows how things change', 'Новые сверху - видно, как всё меняется'],
  Amount: ['Dividend for one share, in dollars', 'Дивиденд на одну акцию в долларах', '$0.50 means 100 shares brought $50', '$0,50 - 100 акций принесли $50', 'A line of growing amounts is a healthy dividend', 'Растущие суммы - здоровый дивиденд'],
  Date: ['The day of the price', 'День цены', 'the last 31 days one by one, before that one line a month', 'последние 31 день по одному, раньше - одна строка в месяц', 'An old last date means late data', 'Старая последняя дата - данные опаздывают'],
  Close: ['What a share cost at the end of the day', 'Сколько стоила акция в конце дня', '$50 on Friday is the last deal of Friday', '$50 в пятницу - последняя сделка пятницы', 'It falls a little on a dividend day, that is normal', 'В день дивиденда немного падает, это нормально'],
  'Adj Close': ['The price as if every dividend had been put back into the stock', 'Цена так, будто все дивиденды вложены обратно', '$45 ten years ago when the real price was $60', '$45 десять лет назад, когда настоящая цена была $60', 'Use it to compare what you really earned', 'По ней сравнивают, сколько вы заработали на самом деле'],
  Volume: ['How many shares changed hands', 'Сколько акций сменили владельца', '1,000,000 shares were bought and sold that day', '1 000 000 акций купили и продали за день', 'A sudden jump means news, very little means it is hard to sell', 'Резкий скачок - новости, очень мало - трудно продать'],
  Revenue: ['All money customers paid in the year', 'Все деньги покупателей за год', '$4B means 4 billion dollars of sales', '$4B - продажи на 4 миллиарда долларов', 'Steady growth from year to year is good', 'Ровный рост от года к году - хорошо'],
  'Gross Profit': ['Sales without what the goods themselves cost', 'Выручка без стоимости самих товаров', '$2B of $4B of sales leaves half', '$2B из $4B выручки - остаётся половина', 'It should grow at least as fast as revenue', 'Должна расти не медленнее выручки'],
  'Operating Income': ['Profit of the main business before interest and tax', 'Прибыль основного бизнеса до процентов и налога', '$800M of $4B of sales is 20 cents of a dollar', '$800M из $4B выручки - 20 центов с доллара', 'Below 0 the business itself loses money', 'Ниже 0 сам бизнес теряет деньги'],
  EBITDA: ['Operating profit before the wear of buildings and machines', 'Операционная прибыль без износа зданий и техники', '$1B when $200M of wear is added to $800M', '$1B, если к $800M прибавить $200M износа', 'Handy for comparing debt, but the wear is a real cost', 'Удобна для сравнения долга, но износ - настоящий расход'],
  'Net Income': ['What is left for the owners after everything', 'Что остаётся владельцам после всех расходов', '$400M of $4B of sales is 10 cents of a dollar', '$400M из $4B выручки - 10 центов с доллара', 'Above 0 is profit, below 0 a loss', 'Выше 0 - прибыль, ниже 0 - убыток'],
  EPS: ['Profit that falls on one share', 'Прибыль на одну акцию', '$2 means your 100 shares earned $200', '$2 - ваши 100 акций заработали $200', 'Growth here is what usually moves the price over years', 'Её рост обычно и двигает цену за годы'],
  'Operating CF': ['Real money the business brought in', 'Живые деньги, которые принёс бизнес', '$600M came to the bank account in the year', '$600M пришло на счёт за год', 'Good when it is not lower than net income', 'Хорошо, когда не ниже чистой прибыли'],
  CapEx: ['Money spent on buildings and equipment', 'Деньги на здания и оборудование', '$200M for a new factory', '$200M на новый завод', 'Growing CapEx should bring growing revenue', 'За ростом затрат должна расти выручка'],
  FCF: ['Money left after running and renewing the business', 'Деньги, которые остались после работы и обновления бизнеса', '$600M came in, $200M went to equipment, $400M is free', 'пришло $600M, $200M ушло на оборудование, $400M свободны', 'It pays dividends, buybacks and debt; below 0 is a warning', 'Из них платят дивиденды, выкуп и долг; ниже 0 - предупреждение'],
  'Dividends Paid': ['All dividends of the year', 'Все дивиденды за год', '$150M went to all shareholders together', '$150M ушло всем акционерам вместе', 'It should stay well below FCF', 'Должно быть заметно меньше FCF'],
  Assets: ['Everything the company owns', 'Всё, чем владеет компания', '$10B of factories, goods and money', '$10B - заводы, товары и деньги', 'Compare it with debt', 'Сравнивайте с долгом'],
  Cash: ['Money at hand at the end of the year', 'Деньги под рукой на конец года', '$1B can be spent at once', '$1B можно потратить сразу', 'More cash than debt is a calm company', 'Денег больше, чем долга, - спокойная компания'],
  Debt: ['Everything borrowed', 'Всё, что взято в долг', '$3B has to be paid back with interest', '$3B нужно вернуть с процентами', 'Debt that grows faster than profit is a risk', 'Долг, который растёт быстрее прибыли, - риск'],
  Equity: ['What belongs to the owners after all debts', 'Что принадлежит владельцам после всех долгов', '$10B of assets with $6B owed leaves $4B', 'активов на $10B, должны $6B - остаётся $4B', 'Below 0 the company owes more than it owns', 'Ниже 0 - компания должна больше, чем имеет'],
};

export const GRID_HEADERS = Object.keys(ROWS);
export function gridTip(header: string): GridTip | null {
  const r = ROWS[header];
  return r ? { meaning: T(r[0], r[1]), example: T(r[2], r[3]), read: T(r[4], r[5]) } : null;
}
