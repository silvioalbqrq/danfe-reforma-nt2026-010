// NT 2026.010 v1.10 (07/12/2026; produção até 01/2027):
//   §4.11  VALOR TOTAL DA NOTA concilia com vNFTot (W60) quando informado
//   §4.5   IS Ad Rem (pISEspec/uTrib/qTrib) ao lado do Ad Valorem, sem '%'
//   §4.4   monofásico do item (gIBSCBSMono) ad valorem/ad rem nos quadros do item
//
// Rodar com `node --test`. Sem dependências.
import test from 'node:test';
import assert from 'node:assert/strict';

import { carregarApp, contextoLimpo, nfe, ICMS_COM_IS } from './apoio/carrega.mjs';

const app = contextoLimpo(carregarApp());
const { parseXML, renderDANFE } = app;

test('v1.10 §4.11: vNFTot informado vira o valor total da nota impresso', () => {
  const xml = nfe({
    imposto: ICMS_COM_IS,
    total: '<ICMSTot><vProd>20.00</vProd><vNF>20.00</vNF><vNFTot>25.50</vNFTot></ICMSTot>'
  });
  const doc = parseXML(xml, 'vnftot.xml');
  assert.equal(doc.tot.vNFTot, 25.5);
  const html = renderDANFE(doc);
  assert.ok(html.includes('25,50'), 'total da nota deve ser o vNFTot');
});

test('v1.10 §4.11: sem vNFTot, vale o vNF do XML', () => {
  const doc = parseXML(nfe({ imposto: ICMS_COM_IS }), 'sem-vnftot.xml');
  assert.equal(doc.tot.vNFTot, null);
  assert.ok(renderDANFE(doc).includes('20,00'));
});

test('§4.5: IS Ad Rem puro (campos planos, sem BC/aliquota percentual inventados)', () => {
  const imposto = `<imposto>
    <ICMS><ICMS00><CST>00</CST><vBC>20.00</vBC><vICMS>3.60</vICMS></ICMS00></ICMS>
    <IS><CSTIS>10</CSTIS><pISEspec>0.2500</pISEspec><uTrib>CX</uTrib><qTrib>120.0000</qTrib><vIS>30.00</vIS></IS>
  </imposto>`;
  const doc = parseXML(nfe({ imposto }), 'is-adrem.xml');
  const it = doc.itens[0];
  assert.equal(it.pISEspec, 0.25);
  assert.equal(it.uTribIS, 'CX');
  assert.equal(it.qTribIS, 120);
  const html = renderDANFE(doc);
  assert.ok(html.includes('IS Ad Rem'), 'rotulo Ad Rem esperado');
  assert.ok(html.includes('0,25'), 'aliquota especifica impressa');
  assert.ok(html.includes('CX'), 'unidade tributavel impressa');
  assert.ok(!html.includes('BC IS'), 'sem vBCIS no XML, nada de BC IS inventado');
});

test('§4.5: Ad Valorem e Ad Rem coexistem no mesmo item', () => {
  const imposto = `<imposto>
    <ICMS><ICMS00><CST>00</CST><vBC>20.00</vBC><vICMS>3.60</vICMS></ICMS00></ICMS>
    <IS><CSTIS>10</CSTIS><vBCIS>20.00</vBCIS><pIS>5.00</pIS><pISEspec>0.2500</pISEspec><uTrib>L</uTrib><qTrib>40.0000</qTrib><vIS>11.00</vIS></IS>
  </imposto>`;
  const html = renderDANFE(parseXML(nfe({ imposto }), 'is-misto.xml'));
  assert.ok(html.includes('BC IS'), 'base ad valorem presente');
  assert.ok(html.includes('IS Ad Rem'), 'parcela ad rem distinta');
});

test('§4.4: gIBSCBSMono do item (ad valorem IBS + ad rem CBS) sai nos quadros', () => {
  const imposto = `<imposto>
    <ICMS><ICMS00><CST>00</CST><vBC>20.00</vBC><vICMS>3.60</vICMS></ICMS00></ICMS>
    <IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib>
      <gIBSCBS><vBC>20.00</vBC><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>2.00</vIBSUF></gIBSUF><gCBS><pCBS>0.90</pCBS><vCBS>18.00</vCBS></gCBS></gIBSCBS>
      <gIBSCBSMono>
        <gIBSMonoAdValorem><pAliqMonoUF>10.00</pAliqMonoUF><vIBSMonoUF>2.00</vIBSMonoUF><vIBSMono>2.00</vIBSMono></gIBSMonoAdValorem>
        <gCBSMonoAdRem><adRemCBS>0.5000</adRemCBS><vCBSMono>1.00</vCBSMono></gCBSMonoAdRem>
        <vTotIBSMonoItem>2.00</vTotIBSMonoItem>
      </gIBSCBSMono>
    </IBSCBS>
  </imposto>`;
  const doc = parseXML(nfe({ imposto }), 'mono-item.xml');
  assert.ok(doc.itens[0].mono, 'grupo monofasico do item deve ser lido');
  assert.equal(doc.itens[0].mono.vIBSMono, 2);
  assert.equal(doc.itens[0].mono.adRemCBS, 0.5);
  const html = renderDANFE(doc);
  assert.ok(html.includes('IBS Mono UF'), 'aliquota mono UF no quadro');
  assert.ok(html.includes('10,00%'), 'ad valorem com %');
  assert.ok(html.includes('CBS Mono Ad Rem'), 'ad rem CBS no quadro');
  assert.ok(html.includes('Total IBS Mono item'), 'total mono do item');
});
