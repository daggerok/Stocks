/// <reference lib="esnext" />
/**
 * The tooltips of the controls of the top panel and the toolbar, by element id: what the control does, an example, how to use it.
 * The page builds the text with the same builder as the column tooltips (tipText); buttons that change their text (theme, 🔍) set it
 * themselves. Pure: no DOM
 */
export type ControlTip = { name: Pair; does: Pair; example: Pair; use: Pair };
type Pair = { en: string; ru: string };
const T = (en: string, ru: string): Pair => ({ en, ru });
const tip = (name: Pair, does: Pair, example: Pair, use: Pair): ControlTip => ({ name, does, example, use });

export const CONTROL_TIPS: Record<string, ControlTip> = {
  'guide-btn': tip(T('Guide', 'Справка'), T('Explains every column, score and button in full', 'Подробно объясняет каждую колонку, оценку и кнопку'), T('open it and type ROIC to read about ROIC', 'откройте и наберите ROIC, чтобы прочитать о ROIC'), T('Tooltips are the short version, the Guide is the full one', 'Подсказки - коротко, Справка - полностью')),
  'signals-btn': tip(T('Signals', 'Сигналы'), T('What changed in the stocks since the last data', 'Что изменилось у акций с прошлых данных'), T('a stock that has just reached the Buy zone', 'акция, которая только что попала в зону покупки'), T('Look here first, then open the stock', 'Загляните сюда первым делом, потом откройте акцию')),
  'sectors-btn': tip(T('Sectors', 'Секторы'), T('Shows which parts of the market are cheap or expensive against their own past', 'Показывает, какие части рынка дёшевы или дороги против своего прошлого'), T('Energy at a P/E lower than its usual one', 'энергетика с P/E ниже своего обычного'), T('Pick a sector, then look at its stocks in the table', 'Выберите сектор и посмотрите его акции в таблице')),
  'settings-btn': tip(T('Settings', 'Настройки'), T('Your own rules for the buy criteria and the scores', 'Ваши правила для критериев покупки и оценок'), T('ask for a ROIC of 12 instead of 9', 'требовать ROIC 12 вместо 9'), T('Every change recounts the table, Reset brings the rules back', 'Каждое изменение пересчитывает таблицу, «Сбросить» возвращает правила')),
  'lang-switch': tip(T('Language', 'Язык'), T('English or Russian for the whole page', 'Английский или русский для всей страницы'), T('RU shows the columns, tooltips and the Guide in Russian', 'RU - колонки, подсказки и Справка по-русски'), T('The choice is remembered', 'Выбор запоминается')),
  'exchange-btn': tip(T('Exchanges', 'Биржи'), T('Which exchanges are shown', 'Акции каких бирж показаны'), T('leave only NYSE to hide the rest', 'оставьте только NYSE, чтобы скрыть остальные'), T('A blue button with a number means something is hidden', 'Синяя кнопка с числом - что-то скрыто')),
  'sector-btn': tip(T('Sectors', 'Секторы'), T('Which sectors are shown in the table', 'Какие секторы показаны в таблице'), T('leave Utilities to compare only them', 'оставьте Utilities, чтобы сравнить только их'), T('A blue button with a number means something is hidden', 'Синяя кнопка с числом - что-то скрыто')),
  'columns-btn': tip(T('Columns', 'Колонки'), T('Which columns the table shows', 'Какие колонки показывает таблица'), T('the Dividends set leaves only what matters for income', 'набор «Дивиденды» оставит только важное для дохода'), T('Take a ready set, switch whole groups, or save your own set', 'Возьмите готовый набор, включайте группы целиком или сохраните свой набор')),
  'filters-btn': tip(T('Filters', 'Фильтры'), T('Shows or hides the row of inputs under the headers', 'Показывает или прячет строку полей под заголовками'), T('type <15 under P/E to keep the cheap stocks', 'наберите <15 под P/E, чтобы оставить дешёвые акции'), T('Hiding the row does not switch the filters off', 'Спрятанная строка фильтры не выключает')),
  'rank-btn': tip(T('Sticky #', 'Sticky #'), T('Keeps the place of a stock in the whole list', 'Сохраняет место акции во всём списке'), T('after a filter the rows can read 1, 4, 7', 'после фильтра строки могут идти 1, 4, 7'), T('Off counts only the shown rows: 1, 2, 3', 'Выключено - считаются только показанные: 1, 2, 3')),
  'stale-control': tip(T('Hide stale', 'Скрыть старые'), T('Hides stocks whose last price is too old', 'Прячет акции, у которых последняя цена слишком старая'), T('10 hides a stock that has not traded for more than 10 days', '10 - скрыть акцию, которая не торговалась больше 10 дней'), T('Switch it on, then set the days', 'Включите и задайте число дней')),
  'actions-btn': tip(T('Actions', 'Действия'), T('Copy tickers, export, clear and the blacklist', 'Копирование тикеров, экспорт, очистка и чёрный список'), T('Export .csv saves the shown rows for a spreadsheet', '«Экспорт .csv» сохранит показанные строки для таблицы'), T('Everything here works with the rows you see now', 'Всё здесь работает с теми строками, которые вы сейчас видите')),
};
