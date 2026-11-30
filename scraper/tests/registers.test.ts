import assert from "node:assert/strict";
import { test } from "node:test";
import * as R from "../registers.ts";
import type { Supplier } from "../suppliers.ts";

const eaeu = R.parseCsv(`Реестр,,,,,,,,,
Вид продукции,No п/п,Государство - член ЕЭС,Рег номер,Название предприятия,Регион,Адрес предприятия,Вид деятельности,Статус,Основание
TP,NN,KS,RC,NC,RC,AC,BC,SC,BC
"Животноводство, Молоко и молочная продукция",3.0,Армения,07904563 ,ООО «Дили»,Тавушский марз,"г.Дилиджан, Мясникян 55  ","Производство, Переработка",Временно ограничен,
Гранулированный корм для рыб,1.0,Армения,43070529,ЧП «Ерануи Агаджанян»,Котайкский марз,г. Абовян,Производство ,разрешено,
Рыба и морепродукты,5.0,Армения,01234567,ООО «Форель»,Арарат,с. Арарат,"Хранение, перевозка, реализация",разрешено,
Молоко и молочная продукция,6.0,Армения,07654321,ООО «Старое»,Ширак,г. Гюмри,Производство,Исключено,
`);
const state = R.parseCsv(`"Реестр
Производственных объектов",,,,,,,,
Идентификационный (учетный) номер,Название предприятия,Юридический адрес,Фактический адрес,Вид деятельности,Основание,Вет номер,Страны,Примечание
AM 0790-4563 ,ООО «Дили»,"Тавушский марз г.Дилиджан","Тавушский марз г.Дилиджан","Производство - Мясо и пищевые мясные продукты: свинина",,,,
AM 0123-4567,ООО «Форель»,Арарат,Арарат,"Производство, Переработка: Рыба и морепродукты - Рыба",,,,
`);

test("CSV keeps quoted commas, doubled quotes and newlines", () => {
  assert.deepEqual(R.parseCsv('a,"b,""c"""\r\n"x\ny",\n'), [["a", 'b,"c"'], ["x\ny", ""]]);
});

test("register rows become food leads; feed and removed operators are dropped", () => {
  const leads = R.eaeuLeads(eaeu);
  assert.deepEqual(leads.map((l) => [l.taxId, l.aisles, l.kind]), [["07904563", ["dairy"], "producer"], ["01234567", ["fish"], "importer"]]);
  assert.equal(leads[0]!.address, "Тавушский марз, г.Дилиджан, Мясникян 55");
});

test("both registers join on the taxpayer number", () => {
  const merged = R.mergeLeads([...R.eaeuLeads(eaeu), ...R.stateRegLeads(state)]);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[0]!.aisles, ["dairy", "meat"]);
  assert.equal(merged[1]!.kind, "producer");
});

test("leads already in the registry are left out (Dili, 2026-11-30)", () => {
  const dili = { name: { en: "Dili", hy: "Դիլի" } } as Supplier;
  assert.deepEqual(R.newLeads(R.eaeuLeads(eaeu), [dili]).map((l) => l.taxId), ["01234567"]);
  assert.deepEqual(R.newLeads(R.eaeuLeads(eaeu), [{ name: { en: "X", hy: "X" }, taxId: "01234567" } as Supplier]).map((l) => l.taxId), ["07904563"]);
});
