import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "../translit.ts";

test("register, Spyur and registry spellings of one company match", () => {
  assert.equal(T.matchScore("ООО «Дили»", "dili-dairy-factory"), 1);
  assert.equal(T.matchScore("ООО «Аштарак Кат»", "ashtarak-kat-dairy-production-company"), 1);
  assert.equal(T.matchScore("ООО <<ЭКОТАВУШ>>", "ecotavush"), 1);
  assert.equal(T.matchScore("Աշտարակ Կաթ", "ashtarak-kat"), 1);
  assert.equal(T.matchScore("ООО «Вамакс»", "dili-dairy-factory"), 0);
});

test("legal forms and quotes do not count as name words", () => {
  assert.deepEqual(T.nameKeys("ООО «Дили»"), ["dili"]);
  assert.deepEqual(T.nameKeys("Ч/П СЕЙРАН АРАКЕЛЯН"), ["seiran", "arakelian"]);
  assert.equal(T.matchScore("ООО", "anything"), 0);
  assert.deepEqual(T.nameKeys("ООО «В.А.с.ГРУП»"), ["vas"]);
  assert.deepEqual(T.nameKeys("ООО «ТТТ»"), []);
  assert.deepEqual(T.nameKeys("ООО «М.А.А.К. ФИШ»"), ["mak"]);
  assert.equal(T.matchScore("ООО «ЛЛ ФИШ»", "Ocean Fish"), 0);
  assert.deepEqual(T.nameKeys("ООО «АММ»"), []);
});

test("partial matches score the share of name words found", () => {
  assert.equal(T.matchScore("ООО «Лидер Ереван»", "lider-llc"), 0.5);
});
