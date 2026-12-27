/// <reference lib="esnext" />
/**
 * The user's own rules of both score blocks (owner 2026-12-27: "all must be configurable", "all must be in guides"): the list of
 * settings with their defaults, limits and texts, read by the Settings window and the Guide, and the functions that turn the saved
 * values into the rules the page scores with. They act in one browser only: criteria.json, scores.json and signals.json are always
 * written with the defaults. Pure: no DOM, no storage
 *
 * - only values that differ from their default are kept, so a later change of a default reaches everybody who did not choose
 * - buyConfigOf: the config of buy-criteria.ts; scoringConfigOf: a copy of config.json (the same object when nothing is changed, so
 *   scores.json stays usable); presetWithRules: the base presets that repeat a rule; labelRules: the texts that name a window
 */
import { REGISTRY } from '../metrics';
import type { Condition, Preset } from '../screener/types';
import { BUY_CONFIG, BUY_CRITERION_IDS, COMPOUNDER_CRITERION_IDS, GROUP_TITLES, STOCK_DEFS, STOCK_GROUPS, STOP_TITLES, yearsEn, yearsRu, type BuyRules, type Config, type Text2 } from './buy-criteria';
import { SCORE_IDS, type Rule, type ScoringConfig } from './types';

export type RuleValue = number | string | boolean;
/** The saved values that differ from the defaults, by field id */
export type RuleValues = Record<string, RuleValue>;
export type RuleField = {
  id: string;
  def: RuleValue;
  /** what this input is when a row has several */
  cap?: Text2;
  /** numbers only */
  min?: number; max?: number; step?: number;
  /** a choice instead of a number or a switch */
  options?: Array<{ value: RuleValue; label: Text2 }>;
};
export type RuleRow = { id: string; name: Text2; hint: Text2; fields: RuleField[] };
export type RuleBlock = { id: string; part: 'criteria' | 'scores'; title: Text2; intro: Text2; rows: RuleRow[] };

const T = (en: string, ru: string): Text2 => ({ en, ru });
type NumberRule = { [K in keyof (Config & BuyRules)]-?: (Config & BuyRules)[K] extends number ? K : never }[keyof (Config & BuyRules)];
const num = (id: NumberRule, min: number, max: number, step: number, cap?: Text2): RuleField => ({ id, def: BUY_CONFIG[id] as number, min, max, step, cap });
const stop = (id: string): RuleField => ({ id: `on.${id}`, def: true, cap: T('Stop on', 'Стоп включён') });

const CRITERIA_BLOCKS: RuleBlock[] = [
  {
    id: 'order', part: 'criteria', title: T('Place in the list and missing data', 'Место в списке и нет данных'),
    intro: T('How the columns "Buy: rank" and the criterion columns order and filter the table', 'Как колонка «Покупка: ранг» и колонки критериев сортируют и фильтруют таблицу'),
    rows: [
      {
        id: 'rank', name: T('Weight of each group in the rank', 'Вес каждой группы в ранге'),
        hint: T('The rank is the sum of the seven group sums, and the place in the list when you sort by "Buy: rank". A weight says how much a group counts. Example: Dividends 2 counts dividends twice, Entry point 0 leaves the price moment out. Use it to put what matters to you on top',
          'Ранг - это сумма семи сумм групп и место в списке, когда вы сортируете по «Покупка: ранг». Вес говорит, насколько группа важна. Пример: «Дивиденды» 2 считает дивиденды дважды, «Точка входа» 0 не учитывает момент цены. Так наверх попадает то, что важно вам'),
        fields: STOCK_GROUPS.map((g) => ({ id: `rank.${g}`, def: BUY_CONFIG.rankWeights[g], min: 0, max: 5, step: 0.5, cap: GROUP_TITLES[g] })),
      },
      {
        id: 'noData', name: T('A stock without data in a filter', 'Акция без данных в фильтре'),
        hint: T('Some criteria cannot be judged: a bank has no EBITDA, a young company no 5 years of history. Example: you filter net debt to EBITDA by >0 and a bank has a dash there. "Fails" hides it, so only checked stocks stay; "Passes" keeps it in the list. It works for column filters and ready presets that read the criteria; in your own preset each condition has its own choice. In sums and the rank a dash counts as 0, and it never fires a stop',
          'Часть критериев посчитать нельзя: у банка нет EBITDA, у молодой компании нет истории за 5 лет. Пример: вы фильтруете чистый долг к EBITDA по >0, а у банка там прочерк. «Не проходит» прячет его, остаются только проверенные; «Проходит» оставляет в списке. Действует на фильтры колонок и готовые пресеты по критериям; в своём пресете у каждого условия свой выбор. В суммах и ранге прочерк считается за 0 и никогда не включает стоп'),
        fields: [{ id: 'noData', def: BUY_CONFIG.noData, options: [{ value: 'fail', label: T('Fails', 'Не проходит') }, { value: 'pass', label: T('Passes', 'Проходит') }] }],
      },
    ],
  },
  {
    id: 'bars', part: 'criteria', title: T('Bars of the criteria', 'Планки критериев'),
    intro: T('The numbers a criterion compares a stock with', 'Числа, с которыми критерий сравнивает акцию'),
    rows: [
      {
        id: 'cutYears', name: T('Dividend cut: years to look back', 'Снижение дивиденда: за сколько лет'),
        hint: T('How many complete years must pass without a cut. Example: a company cut its dividend 7 years ago; with 5 it is clean (+1), with 10 it gets -2 and a stop. When the dividend history is shorter than your number, the answer is "no data", never "no cut". It drives the criterion, the stop and Balanced compounder, and their names show your number. More years is stricter',
          'Сколько полных лет должно пройти без снижения. Пример: компания снизила дивиденд 7 лет назад; с числом 5 она чистая (+1), с числом 10 получает -2 и стоп. Если история дивидендов короче вашего числа, ответ - «нет данных», а не «не снижала». Действует на критерий, стоп и «Сбалансированный компаундер», ваше число видно в их названиях. Больше лет - строже'),
        fields: [num('cutYears', 1, 25, 1, T('Window, years', 'Окно, лет'))],
      },
      {
        id: 'roicHurdle', name: T('ROIC bar', 'Планка ROIC'),
        hint: T('ROIC is what the business earns a year on the money put into it. The bar stands for the price of that money. Example: with 9, a ROIC of 9% gives 0, 12% gives +1, 15% gives +2, 20% gives +3 and below 0% gives -3. Raise it to accept only stronger businesses',
          'ROIC - сколько бизнес зарабатывает в год на вложенные в него деньги. Планка заменяет цену этих денег. Пример: при 9 ROIC 9% даёт 0, 12% даёт +1, 15% даёт +2, 20% даёт +3, а ниже 0% даёт -3. Поднимите её, чтобы проходил только более сильный бизнес'),
        fields: [num('roicHurdle', 1, 40, 0.5, T('ROIC, %', 'ROIC, %'))],
      },
      {
        id: 'chowder', name: T('Chowder bar', 'Планка Chowder'),
        hint: T('The Chowder number is the dividend yield plus its yearly growth over 5 years. Example: a yield of 3% and growth of 10% give 13, which is 1 above the bar of 12. Slow and steady utilities and telecoms have a lower bar. A higher bar asks for more income or faster growth',
          'Число Chowder - это доходность плюс годовой рост дивиденда за 5 лет. Пример: доходность 3% и рост 10% дают 13, на 1 выше планки 12. У спокойных коммунальных компаний и телекома планка ниже. Выше планка - нужен больший доход или более быстрый рост'),
        fields: [num('chowderHurdle', 0, 40, 0.5, T('Most stocks', 'Большинство акций')), num('chowderHurdleUtilitiesTelecom', 0, 40, 0.5, T('Utilities and telecom', 'Коммунальные и телеком'))],
      },
    ],
  },
  {
    id: 'stops', part: 'criteria', title: T('Stops', 'Стопы'),
    intro: T('A stop is a hard "do not buy" shown in red, however good the sums are. Switch one off and it no longer counts; the integer of its criterion stays', 'Стоп - жёсткое «не покупать», показанное красным, какими бы хорошими ни были суммы. Выключенный стоп не считается, оценка его критерия остаётся'),
    rows: [
      {
        id: 'stopDividendCut5Y', name: T('Dividend cut', 'Снижение дивиденда'),
        hint: T('Fires when the dividend was cut within the years set above in Bars of the criteria. Example: a company that halved its dividend 3 years ago is stopped. Switch it off when you do not buy for income',
          'Срабатывает, если дивиденд снижали за число лет, заданное выше в планках критериев. Пример: компания, которая 3 года назад урезала дивиденд вдвое, остановлена. Выключите, если покупаете не ради дохода'),
        fields: [stop('stopDividendCut5Y')],
      },
      {
        id: 'stopExpensiveVsOwn5Y', name: T('Expensive against its own 5 years', 'Дорого к своим 5 годам'),
        hint: T('Compares today\'s P/FCF (else P/E) with the stock\'s own last 5 years. 90 means it was cheaper than today 90% of the time. Example: with 90 only the most expensive tenth stops a stock, with 80 the top fifth does. Lower is stricter',
          'Сравнивает сегодняшний P/FCF (иначе P/E) со своими последними 5 годами. 90 значит, что 90% времени акция стоила дешевле, чем сегодня. Пример: при 90 останавливает только самая дорогая десятая часть, при 80 - верхняя пятая. Меньше - строже'),
        fields: [stop('stopExpensiveVsOwn5Y'), num('expensivePct', 50, 100, 1, T('from, %', 'от, %'))],
      },
      {
        id: 'stopYieldTrap1Y5Y', name: T('Yield trap', 'Ловушка доходности'),
        hint: T('A yield can be high only because the price fell. Fires when the yield is high and either the price fell a lot in a year or the yield is far above its own 5 year average. Example: a yield of 8% after a price fall of 35%. Lower numbers catch more traps and more false alarms',
          'Доходность бывает высокой только потому, что упала цена. Срабатывает, когда доходность высока и либо цена за год сильно упала, либо доходность намного выше своей средней за 5 лет. Пример: доходность 8% после падения цены на 35%. Меньшие числа ловят больше ловушек и дают больше ложных тревог'),
        fields: [stop('stopYieldTrap1Y5Y'), num('trapYield', 1, 30, 0.5, T('yield from, %', 'доходность от, %')), num('trapFall', 1, 90, 1, T('fall in 1Y from, %', 'падение за год от, %')), num('trapVsAvg', 1, 5, 0.1, T('or times its average', 'или раз к своей средней'))],
      },
      {
        id: 'stopDivOutpacesFcf5Y', name: T('Dividend outpaces cash flow', 'Дивиденд растёт быстрее потока'),
        hint: T('The dividend grows faster than the cash that pays for it. Fires when the yearly gap over 5 years is above the first number and the payout already takes the second. Example: dividend +12% a year, cash flow per share +4%, payout 70%: a gap of 8, stop. Lower numbers are stricter',
          'Дивиденд растёт быстрее денег, из которых его платят. Срабатывает, когда разрыв в год за 5 лет больше первого числа, а выплата уже забирает долю из второго. Пример: дивиденд +12% в год, поток на акцию +4%, выплата 70%: разрыв 8, стоп. Меньше числа - строже'),
        fields: [stop('stopDivOutpacesFcf5Y'), num('outpaceGap', 0, 50, 0.5, T('gap above, points', 'разрыв больше, п.п.')), num('outpacePayout', 0, 200, 5, T('payout from, %', 'выплата от, %'))],
      },
      {
        id: 'stopMarginsFalling3Y', name: T('Margins falling', 'Маржи падают'),
        hint: T('The company keeps less of every dollar of sales. Fires when both the gross and the operating margin lose this many points a year over 3 years. Example: from 40% down to 34% in 3 years loses 2 points a year. A smaller number is stricter',
          'С каждого доллара выручки остаётся всё меньше. Срабатывает, когда и валовая, и операционная маржа теряют столько пунктов в год за 3 года. Пример: с 40% до 34% за 3 года - это потеря 2 пунктов в год. Меньше число - строже'),
        fields: [stop('stopMarginsFalling3Y'), num('marginFall', 0.1, 20, 0.1, T('fall from, points a year', 'падение от, п.п. в год'))],
      },
      {
        id: 'stopPayoutAboveFcf', name: T('Payout above cash flow', 'Выплаты выше потока'),
        hint: T('The dividend costs more than the business brings in. Example: 120 means $1.20 is paid out for every $1.00 of cash flow, so the rest comes from debt or savings. REITs are judged by FFO, banks and utilities by profit. Lower it to 80 to keep a reserve',
          'Дивиденд стоит больше, чем приносит бизнес. Пример: 120 значит, что на каждый $1,00 потока выплачено $1,20, остальное берут из долга или запасов. REIT судят по FFO, банки и коммунальные - по прибыли. Поставьте 80, чтобы оставался запас'),
        fields: [stop('stopPayoutAboveFcf'), num('payoutMax', 20, 300, 5, T('above, %', 'выше, %'))],
      },
      {
        id: 'stopFcfNegative2Y', name: T('Negative free cash flow', 'Отрицательный свободный поток'),
        hint: T('The business spends more cash than it earns, year after year. Example: with 2, a company with two losing years in a row is stopped, one bad year is forgiven. Set 1 to forgive nothing. Banks, insurers, utilities and REITs are not judged by it',
          'Бизнес год за годом тратит больше денег, чем зарабатывает. Пример: при 2 компания с двумя такими годами подряд остановлена, один плохой год прощается. Поставьте 1, чтобы не прощать ничего. Банки, страховщики, коммунальные и REIT по этому не судят'),
        fields: [stop('stopFcfNegative2Y'), num('fcfNegativeYears', 1, 10, 1, T('years in a row', 'лет подряд'))],
      },
    ],
  },
  {
    id: 'balanced', part: 'criteria', title: T('Tag and preset Balanced compounder', 'Тег и пресет «Сбалансированный компаундер»'),
    intro: T('A regular business that pays a moderate, covered dividend from a steady cash flow and did not cut it. The years without a cut are the ones set in Bars of the criteria', 'Обычный бизнес, который платит умеренный дивиденд, покрытый ровным потоком, и не снижал его. Годы без снижения - те, что заданы в планках критериев'),
    rows: [
      {
        id: 'balancedYield', name: T('Dividend yield', 'Дивидендная доходность'),
        hint: T('The yield is the yearly dividend as a share of the price. Example: $2.50 a year on a $100 stock is 2.5% and passes 1.8 to 3. A lower yield leaves little income, a higher one often means slow growth or risk. A wider band gives a longer list',
          'Доходность - годовой дивиденд как доля цены. Пример: $2,50 в год на акцию за $100 - это 2,5%, в полосу от 1,8 до 3 проходит. Ниже - дохода мало, выше - часто медленный рост или риск. Шире полоса - длиннее список'),
        fields: [num('balancedYieldMin', 0, 20, 0.1, T('from, %', 'от, %')), num('balancedYieldMax', 0, 20, 0.1, T('to, %', 'до, %'))],
      },
      {
        id: 'balancedFcfVolatility', name: T('Steady cash flow', 'Ровный поток'),
        hint: T('How much free cash flow jumps from year to year over 5 years. Example: 10 is almost a straight line, 100 is a roller coaster. A smaller number keeps only calm businesses',
          'Насколько свободный поток скачет от года к году за 5 лет. Пример: 10 - почти прямая линия, 100 - американские горки. Меньше число - остаются только спокойные компании'),
        fields: [num('balancedFcfVolatility', 5, 200, 5, T('at most', 'не больше'))],
      },
      {
        id: 'balancedCover', name: T('Dividend cover score', 'Оценка покрытия дивиденда'),
        hint: T('The lowest score of the criterion Dividend cover, from -3 to +2. Example: 0 lets in a payout of up to 75% of cash flow, 1 up to 60%, 2 up to 40%. A higher number asks for a safer dividend',
          'Самая низкая допустимая оценка критерия «Покрытие дивиденда», от -3 до +2. Пример: 0 пропускает выплату до 75% потока, 1 - до 60%, 2 - до 40%. Больше число - надёжнее дивиденд'),
        fields: [num('balancedCover', -3, 2, 1, T('from', 'от'))],
      },
    ],
  },
];

// ---- the five scores 0-100: every field reads its default from config.json ----

const pctOf = (share: number): number => Math.round(share * 1000) / 10;
const ruleOf = (list: Rule[] | undefined, id: string): Rule | undefined => (list ?? []).filter((r) => r.id === id)[0];
/** The number of the condition on `metric` of a rule (an Altman bar, a market cap) */
const conditionOf = (rule: Rule | undefined, metric: string): Condition | undefined => (rule ? rule.conditions.filter((c) => c.metric === metric)[0] : undefined);
const RULE_NUMBERS: Array<{ id: string; list: 'stopFactors' | 'buyCaps'; rule: string; metric: string; scale: number; title?: (v: number) => Text2 }> = [
  { id: 'altman', list: 'stopFactors', rule: 'altman-distress-classic', metric: 'altmanZ', scale: 1 },
  { id: 'altman2', list: 'stopFactors', rule: 'altman-distress-z2', metric: 'altmanZ', scale: 1 },
  { id: 'fcfYears', list: 'stopFactors', rule: 'fcf-negative-3y', metric: 'fcfNegativeYears', scale: 1, title: (v) => T(`Negative free cash flow ${yearsEn(v)} in a row`, `Отрицательный свободный поток ${yearsRu(v)} подряд`) },
  { id: 'runway', list: 'stopFactors', rule: 'cash-runway-short', metric: 'cashRunwayMonths', scale: 1, title: (v) => T(`Cash for less than ${v} months`, `Кэша меньше чем на ${v} мес.`) },
  { id: 'minCap', list: 'buyCaps', rule: 'small-cap', metric: 'marketCap', scale: 1e9, title: (v) => T(`Market cap below $${v}B`, `Капитализация меньше $${v} млрд`) },
];

function scoresBlock(c: ScoringConfig): RuleBlock {
  const kinds = Object.keys(c.archetypes);
  const perKind = (key: string, value: (kind: string) => number): RuleField[] => kinds.map((k) => ({ id: `s.${k}.${key}`, def: value(k), min: 0, max: 100, step: 1, cap: c.archetypes[k].title as Text2 }));
  const ruleField = (id: string, min: number, max: number, step: number, cap?: Text2): RuleField => {
    const r = RULE_NUMBERS.filter((x) => x.id === id)[0];
    return { id: `s.${id}`, def: Number(conditionOf(ruleOf(c[r.list], r.rule), r.metric)?.value) / r.scale, min, max, step, cap };
  };
  const weightHint: Record<string, Text2> = {
    cheap: T('Cheap: is the price low for the profit and cash, against the sector and its own past', '«Дёшево»: низка ли цена к прибыли и потоку, против сектора и своего прошлого'),
    quality: T('Quality: does the business earn well on its money and keep its margins', '«Качественно»: хорошо ли бизнес зарабатывает на свои деньги и держит маржу'),
    safety: T('Safety: can it carry its debt', '«Безопасно»: по силам ли ему долг'),
    dividend: T('Dividend: how long, how fast and how safely it pays; only for payers', '«Дивиденд»: как долго, как быстро растёт и насколько надёжно платит; только для плательщиков'),
    entry: T('Entry point: how far the price is below its highs', '«Точка входа»: насколько цена ниже своих максимумов'),
  };
  return {
    id: 'scores', part: 'scores', title: T('Rules of the scores', 'Правила оценок'),
    intro: T('A stock is first sorted into a kind: stable, growth or volatile. Each kind has its own weights and bars', 'Сначала акция относится к виду: стабильная, растущая или волатильная. У каждого вида свои веса и планки'),
    rows: [
      ...SCORE_IDS.map((s): RuleRow => ({
        id: `w.${s}`, name: T(`Weight of ${c.scores[s].title.en} in the total`, `Вес «${c.scores[s].title.ru}» в общей оценке`),
        hint: T(`${weightHint[s].en}. The weight is its share of the total score, only the proportion of the five matters. Example: 40 next to four weights of 15 makes it 40% of the total, 0 leaves it out. Raise what matters most to you`,
          `${weightHint[s].ru}. Вес - её доля в общей оценке, важно только соотношение пяти весов. Пример: 40 рядом с четырьмя весами по 15 - это 40% общей оценки, 0 её не учитывает. Поднимите то, что важнее вам`),
        fields: perKind(s, (k) => pctOf(c.archetypes[k].scoreWeights[s])),
      })),
      {
        id: 'buy', name: T('Buy zone from', '«Зона покупки» от'),
        hint: T('The total score from which the status says Buy zone. Example: with 65 a stable stock with 70 is in the Buy zone and one with 60 is Watch. Raise it for a shorter, stronger list',
          'Общая оценка, с которой статус говорит «Зона покупки». Пример: при 65 стабильная акция с 70 - в зоне покупки, с 60 - «Наблюдать». Поднимите, чтобы список был короче и сильнее'),
        fields: perKind('buy', (k) => c.archetypes[k].buy),
      },
      {
        id: 'reject', name: T('Rejected below', '«Отклонена» ниже'),
        hint: T('The total score below which the status says Rejected. Example: with 35 a stock with 30 is rejected, one with 40 is Watch. It cannot be above the Buy zone bar',
          'Общая оценка, ниже которой статус говорит «Отклонена». Пример: при 35 акция с 30 отклонена, с 40 - «Наблюдать». Не может быть выше планки зоны покупки'),
        fields: perKind('reject', (k) => c.archetypes[k].reject),
      },
      {
        id: 'cap', name: T('Smallest company in the Buy zone', 'Самая маленькая компания в зоне покупки'),
        hint: T('The market cap is the price of the whole company. A smaller one is at most Watch, however high it scores. Example: with 2, a company worth $1.5B never shows as a buy. Set 0 to allow every size',
          'Капитализация - цена всей компании. Более мелкая получает максимум «Наблюдать», какой бы высокой ни была оценка. Пример: при 2 компания за $1,5 млрд никогда не покажется покупкой. 0 пропускает любой размер'),
        fields: [ruleField('minCap', 0, 1000, 0.5, T('$ billion', 'млрд $'))],
      },
      {
        id: 'missing', name: T('Missing data', 'Нет данных'),
        hint: T('First number: a score stays empty when less than this share of its metrics has a value (Cheap has its own 25%). Second: an empty score with at least this weight counts as 0 and keeps the stock out of the Buy zone. Example: with 15, no Cheap score at a weight of 25 blocks a buy. Set 100 to let stocks with gaps through',
          'Первое число: оценка пуста, если значения есть у меньшей доли её метрик (у «Дёшево» своя доля 25%). Второе: пустая оценка с таким весом и больше считается за 0 и не пускает акцию в зону покупки. Пример: при 15 отсутствие «Дёшево» с весом 25 не даёт покупку. 100 пропускает акции с пробелами'),
        fields: [
          { id: 's.minShare', def: pctOf(c.minWeightShare), min: 5, max: 100, step: 5, cap: T('data needed, %', 'нужно данных, %') },
          ...(c.buyRequiresScores ? [{ id: 's.required', def: pctOf(c.buyRequiresScores.minWeight), min: 1, max: 100, step: 1, cap: T('blocks from weight, %', 'мешает с веса, %') }] : []),
        ],
      },
      {
        id: 'group', name: T('Smallest sector to compare in', 'Самый маленький сектор для сравнения'),
        hint: T('A score says how a stock ranks inside its sector. With fewer stocks than this having a value, it is compared with the whole market instead. Example: with 20, a sector of 12 banks with a P/E is too small',
          'Оценка говорит, какое место акция занимает в своём секторе. Если значение есть у меньшего числа акций, сравнение идёт со всем рынком. Пример: при 20 сектор из 12 банков с P/E слишком мал'),
        fields: [{ id: 's.minGroup', def: c.minGroupSize, min: 2, max: 500, step: 1, cap: T('stocks', 'акций') }],
      },
      {
        id: 'cut', name: T('Dividend cut in the Dividend score', 'Снижение дивиденда в оценке «Дивиденд»'),
        hint: T('The Dividend score gives points for no cut in this many years. It is separate from the criterion above. Example: a cut 7 years ago costs points with 10 and none with 5. With 5 a dividend history shorter than 5 years gives no points and takes none',
          'Оценка «Дивиденд» даёт баллы, если снижения не было за столько лет. Она отдельна от критерия выше. Пример: снижение 7 лет назад отнимает баллы при 10 и не отнимает при 5. При 5 история короче 5 лет не даёт и не отнимает баллы'),
        fields: [{ id: 's.cutYears', def: 10, options: [{ value: 5, label: T('5 years', '5 лет') }, { value: 10, label: T('10 years', '10 лет') }] }],
      },
      {
        id: 'altman', name: T('Bankruptcy risk (Altman Z)', 'Риск банкротства (Altman Z)'),
        hint: T('Altman Z adds up balance sheet figures into one number; a low one warned of many past bankruptcies. A stable or volatile stock below the bar is Rejected. Example: 1.2 is below 1.81, the danger zone; 4 is safe. The second bar is for companies that are not manufacturers',
          'Altman Z складывает цифры баланса в одно число; низкое предупреждало о многих банкротствах. Стабильная или волатильная акция ниже планки отклонена. Пример: 1,2 ниже 1,81 - опасная зона, 4 - спокойно. Вторая планка - для компаний не из производства'),
        fields: [ruleField('altman', 0, 10, 0.01, T('Manufacturers', 'Производство')), ruleField('altman2', 0, 10, 0.01, T('Others', 'Остальные'))],
      },
      {
        id: 'cash', name: T('Cash stops', 'Стопы по деньгам'),
        hint: T('A stable stock is Rejected after this many years in a row of negative free cash flow, a growing one when its cash lasts for fewer months than this. Example: $100M of cash with $10M burned a month lasts 10 months, below 12',
          'Стабильная акция отклонена после стольких лет подряд с отрицательным свободным потоком, растущая - если денег хватит меньше чем на столько месяцев. Пример: $100 млн при трате $10 млн в месяц хватит на 10 месяцев, это меньше 12'),
        fields: [ruleField('fcfYears', 1, 10, 1, T('years, stable', 'лет, стабильная')), ruleField('runway', 1, 60, 1, T('months, growth', 'месяцев, растущая'))],
      },
      {
        id: 'colors', name: T('Colors of a score', 'Цвета оценки'),
        hint: T('A score from the first number is green, below the second red, between them amber. Example: with 70 and 40 a score of 55 is amber. Colors change nothing else',
          'Оценка от первого числа зелёная, ниже второго красная, между ними жёлтая. Пример: при 70 и 40 оценка 55 жёлтая. Больше цвета ни на что не влияют'),
        fields: [{ id: 's.good', def: c.colors.good, min: 0, max: 100, step: 1, cap: T('green from', 'зелёный от') }, { id: 's.bad', def: c.colors.bad, min: 0, max: 100, step: 1, cap: T('red below', 'красный ниже') }],
      },
    ],
  };
}

/** The two parts of the Settings window, each with what it is */
export const RULE_PARTS: Array<{ id: RuleBlock['part']; title: Text2; intro: Text2 }> = [
  {
    id: 'criteria', title: T('Buy criteria: -3 to +3', 'Критерии покупки: от -3 до +3'),
    intro: T('The card Buy criteria on a stock\'s page and the columns "Buy: ...". Each criterion compares the stock with fixed bars: +3 is great, 0 is so-so, -3 is bad. Use it to see what exactly is good or bad in one stock and whether a stop says no',
      'Карточка «Критерии покупки» на странице акции и колонки «Покупка: ...». Каждый критерий сравнивает акцию с постоянными планками: +3 отлично, 0 так себе, -3 плохо. По ним видно, что именно в акции хорошо или плохо и нет ли стопа'),
  },
  {
    id: 'scores', title: T('Scores: 0 to 100', 'Оценки: от 0 до 100'),
    intro: T('The five scores, the total score and the status. Each compares the stock with other stocks: 100 is the best of its sector, 50 the middle, 0 the worst. Use them to find candidates in the whole table, then check a candidate with the buy criteria',
      'Пять оценок, общая оценка и статус. Они сравнивают акцию с другими: 100 - лучшая в своём секторе, 50 - середина, 0 - худшая. По ним ищут кандидатов во всей таблице, а кандидата проверяют по критериям покупки'),
  },
];

/** Every block of settings; the scores block needs config.json, so it is missing until the page has loaded it */
export const ruleBlocks = (config: ScoringConfig | null): RuleBlock[] => (config ? CRITERIA_BLOCKS.concat([scoresBlock(config)]) : CRITERIA_BLOCKS);
export const blockFields = (block: RuleBlock): RuleField[] => block.rows.reduce((all: RuleField[], r) => all.concat(r.fields), []);
const allFields = (config: ScoringConfig | null): RuleField[] => ruleBlocks(config).reduce((all: RuleField[], b) => all.concat(blockFields(b)), []);

/** Pairs that must keep their order: the first is never above the second */
const pairsOf = (config: ScoringConfig | null): Array<[string, string]> => [['balancedYieldMin', 'balancedYieldMax'] as [string, string], ['s.bad', 's.good'] as [string, string]]
  .concat(config ? Object.keys(config.archetypes).map((k): [string, string] => [`s.${k}.reject`, `s.${k}.buy`]) : []);

/** The value a field accepts: a number inside its limits, one of its options, a boolean; undefined for anything else */
export function acceptedValue(field: RuleField, value: unknown): RuleValue | undefined {
  if (field.options) return field.options.some((o) => o.value === value) ? (value as RuleValue) : undefined;
  if (typeof field.def === 'boolean') return typeof value === 'boolean' ? value : undefined;
  if (typeof value !== 'number' || !isFinite(value) || value < (field.min as number) || value > (field.max as number)) return undefined;
  const step = field.step as number;
  return Number((Math.round(value / step) * step).toFixed(4));
}

export const ruleValue = (values: RuleValues, field: RuleField): RuleValue => values[field.id] ?? field.def;

/** The values with one field changed; the other end of a pair moves along when the order would break. The same object when the value is not accepted */
export function withRule(values: RuleValues, config: ScoringConfig | null, id: string, value: unknown): RuleValues {
  const fields: Record<string, RuleField> = {};
  allFields(config).forEach((f) => { fields[f.id] = f; });
  const accepted = fields[id] ? acceptedValue(fields[id], value) : undefined;
  if (accepted === undefined) return values;
  const out: RuleValues = { ...values, [id]: accepted };
  pairsOf(config).forEach(([low, high]) => {
    if (ruleValue(out, fields[low] ?? { id: low, def: 0 }) <= ruleValue(out, fields[high] ?? { id: high, def: 0 })) return;
    if (id === low) out[high] = accepted;
    else if (id === high) out[low] = accepted;
  });
  Object.keys(out).forEach((k) => { if (fields[k] && out[k] === fields[k].def) delete out[k]; });
  return out;
}

export function withoutBlock(values: RuleValues, block: RuleBlock): RuleValues {
  const out = { ...values };
  blockFields(block).forEach((f) => { delete out[f.id]; });
  return out;
}

/** Saved values read back: unknown ids, values outside the limits and defaults are dropped. The ids of the scores block (s.) wait untouched until its config is here */
export function parseRules(saved: unknown, config: ScoringConfig | null): RuleValues {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
  const source = saved as Record<string, unknown>;
  let out: RuleValues = {};
  allFields(config).forEach((f) => { if (f.id in source) out = withRule(out, config, f.id, source[f.id]); });
  if (!config) Object.keys(source).forEach((id) => { if (id.indexOf('s.') === 0) out[id] = source[id] as RuleValue; });
  return out;
}

/** The rules of the buy criteria: the published defaults with the user's values over them */
export function buyConfigOf(values: RuleValues): Config & BuyRules {
  const out: Config & BuyRules = { ...BUY_CONFIG, rankWeights: { ...BUY_CONFIG.rankWeights }, stopsOff: [] };
  const target = out as unknown as Record<string, unknown>;
  Object.keys(values).forEach((id) => {
    if (id.indexOf('s.') === 0) return;
    if (id.indexOf('rank.') === 0) out.rankWeights[id.slice(5)] = values[id] as number;
    else if (id.indexOf('on.') === 0) { if (values[id] === false) (out.stopsOff as string[]).push(id.slice(3)); }
    else target[id] = values[id];
  });
  return out;
}

/** config.json with the user's values; the same object when none belongs to it */
export function scoringConfigOf(base: ScoringConfig, values: RuleValues): ScoringConfig {
  const has = (id: string): boolean => `s.${id}` in values;
  const v = (id: string): number => values[`s.${id}`] as number;
  if (!Object.keys(values).some((id) => id.indexOf('s.') === 0)) return base;
  const c = JSON.parse(JSON.stringify(base)) as ScoringConfig;
  Object.keys(c.archetypes).forEach((k) => {
    const a = c.archetypes[k];
    if (has(`${k}.buy`)) a.buy = v(`${k}.buy`);
    if (has(`${k}.reject`)) a.reject = v(`${k}.reject`);
    if (!SCORE_IDS.some((s) => has(`${k}.${s}`))) return;
    const weights = SCORE_IDS.map((s) => (has(`${k}.${s}`) ? v(`${k}.${s}`) : pctOf(a.scoreWeights[s])));
    const sum = weights.reduce((x, y) => x + y, 0);
    if (sum > 0) SCORE_IDS.forEach((s, i) => { a.scoreWeights[s] = weights[i] / sum; }); // five zeros say nothing: the defaults stay
  });
  if (has('minShare')) c.minWeightShare = v('minShare') / 100;
  if (has('required') && c.buyRequiresScores) c.buyRequiresScores.minWeight = v('required') / 100;
  if (has('minGroup')) c.minGroupSize = v('minGroup');
  if (has('good')) c.colors.good = v('good');
  if (has('bad')) c.colors.bad = v('bad');
  RULE_NUMBERS.filter((r) => has(r.id)).forEach((r) => {
    const rule = ruleOf(c[r.list], r.rule), condition = conditionOf(rule, r.metric);
    if (!rule || !condition) return;
    condition.value = v(r.id) * r.scale;
    if (r.title) rule.title = r.title(v(r.id));
  });
  if (v('cutYears') === 5) {
    c.scores.dividend.items.forEach((item) => { if (item.metric === 'dividendCut10y') item.metric = 'dividendCut5y'; });
    c.notes.forEach((note) => { if (note.condition.metric === 'dividendCut10y') { note.condition.metric = 'dividendCut5y'; note.text = T('dividend cut in 5 years', 'сокращал дивиденд за 5 лет'); } });
  }
  return c;
}

const CRITERIA_IDS = BUY_CRITERION_IDS.concat(COMPOUNDER_CRITERION_IDS);
export const isCriterion = (id: string): boolean => CRITERIA_IDS.indexOf(id) >= 0;
const inYears = (text: string, years: number): string => text.replace(/\b5 years\b/g, yearsEn(years)).replace(/5 лет/g, yearsRu(years)).replace(/\b5Y\b/g, `${years}Y`);

/** A base preset under the user's rules: Balanced compounder takes its numbers and window, a criterion condition its rule for missing data. The same object under the defaults */
export function presetWithRules(preset: Preset, rules: Config & BuyRules): Preset {
  const conditions = preset.conditions.map((c): Condition => {
    let out = c;
    if (preset.id === 'balanced-compounder') {
      if (c.metric === 'dividendYield' && (rules.balancedYieldMin !== BUY_CONFIG.balancedYieldMin || rules.balancedYieldMax !== BUY_CONFIG.balancedYieldMax)) out = { ...c, value: [rules.balancedYieldMin, rules.balancedYieldMax] };
      if (c.metric === 'fcfVolatility5y' && rules.balancedFcfVolatility !== c.value) out = { ...c, value: rules.balancedFcfVolatility };
      if (c.metric === 'cDivCover' && rules.balancedCover !== c.value) out = { ...c, value: rules.balancedCover };
    }
    return rules.noData === 'pass' && isCriterion(c.metric) ? { ...out, missing: 'skip' } : out;
  });
  const renamed = preset.id === 'balanced-compounder' && rules.cutYears !== BUY_CONFIG.cutYears;
  if (!renamed && conditions.every((c, i) => c === preset.conditions[i])) return preset;
  const text = (x: Text2): Text2 => ({ en: inYears(x.en, rules.cutYears), ru: inYears(x.ru, rules.cutYears) });
  const title = renamed ? text(preset.title as Text2) : preset.title;
  // the numbers of the description are the defaults: under other rules the conditions below the chip show the real ones
  const description = preset.id === 'balanced-compounder'
    ? T(`A payer with a yield of ${rules.balancedYieldMin} to ${rules.balancedYieldMax}%, steady free cash flow, no dividend cut in ${yearsEn(rules.cutYears)}, a covered dividend, a regular business and no active buy stop, by your Settings`,
      `Плательщик с доходностью от ${rules.balancedYieldMin} до ${rules.balancedYieldMax}%, ровным свободным потоком, без снижения дивиденда за ${yearsRu(rules.cutYears)}, с покрытым дивидендом, обычный бизнес и без активных стопов покупки, по вашим настройкам`)
    : preset.description;
  return { ...preset, title, description, conditions };
}

type Labelled = { text: Text2; base: Text2 };
let labelled: { cut: Labelled[]; fcf: Labelled[] } | null = null;
/** Puts the chosen windows into the shown names and tips of the criterion, the stops and the tag; their ids keep the default window. Called by the page only, the published files are written without it */
export function labelRules(rules: Config & BuyRules): void {
  if (!labelled) {
    const keep = (texts: Array<Text2 | undefined>): Labelled[] => texts.filter((x): x is Text2 => !!x).map((text) => ({ text, base: { ...text } }));
    const def = STOCK_DEFS.filter((d) => d.id === 'cNoCut5Y')[0];
    const metrics = ['cNoCut5Y', 'balancedCompounder5Y'].map((id) => REGISTRY.byId[id]);
    labelled = {
      cut: keep([def.name, def.tip, STOP_TITLES.stopDividendCut5Y].concat(metrics.reduce((all: Text2[], m) => all.concat([m.name, m.guide] as Text2[]), []), metrics.map((m) => m.short as Text2).filter((x) => x !== def.tip))),
      fcf: keep([STOP_TITLES.stopFcfNegative2Y]),
    };
  }
  labelled.cut.forEach(({ text, base }) => { text.en = inYears(base.en, rules.cutYears); text.ru = inYears(base.ru, rules.cutYears); });
  labelled.fcf.forEach(({ text, base }) => { text.en = base.en.replace('2+', `${rules.fcfNegativeYears}+`); text.ru = base.ru.replace('2+', `${rules.fcfNegativeYears}+`); });
}
