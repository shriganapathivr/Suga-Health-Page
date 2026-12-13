// Prescription editor on the doctor dashboard. Uses the page's own field, table and button styles.
module.exports = function (edit) {
  edit('doctor/index.html', [
    // styles, built from the page's existing tokens
    ["@media (max-width:640px){.two{grid-template-columns:minmax(0,1fr)}}\n</style>",
     "@media (max-width:640px){.two{grid-template-columns:minmax(0,1fr)}}\n" +
     ".rxin{width:100%;min-width:0;height:40px;padding:0 10px;border:1.5px solid rgba(26,26,26,0.3);border-radius:10px;background:#FFFFFF;color:#1A1A1A;font-size:14px}\n" +
     ".rxin:focus,.rxarea:focus{outline:2px solid #1A1A1A;outline-offset:2px}\n" +
     ".rxarea{display:block;width:100%;resize:vertical;line-height:1.5}\n" +
     ".rxtop{display:flex;align-items:center;gap:12px}\n" +
     ".rxgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}\n" +
     ".rxlab{display:block;min-width:0;font-size:12px;font-weight:500}\n" +
     ".rxlab span{display:block;margin-bottom:4px}\n" +
     ".rxrm{flex:0 0 auto;display:inline-flex;align-items:center;min-height:40px;padding:0;border:none;background:none;color:#1A1A1A;font-size:13px;font-weight:600;text-decoration:underline;cursor:pointer}\n" +
     "@media (max-width:767px){.rxgrid{grid-template-columns:repeat(2,minmax(0,1fr))}.rxin{height:44px;font-size:16px}}\n" +
     "</style>"],
    // diagnosis
    ['<div class="field bt">{{p.diagnosis}}</div>',
     '<sc-if value="{{p.sent}}"><div class="field bt">{{p.diagnosis}}</div></sc-if>\n' +
     '<sc-if value="{{p.editing}}"><textarea id="rxdx" class="field bt rxarea" rows="2" aria-label="Diagnosis" value="{{p.diagnosis}}" onChange="{{setDx}}"></textarea></sc-if>'],
    // medicines: the original table once sent, one panel per medicine while a draft
    ['<div class="medbox"', '<sc-if value="{{p.sent}}">\n<div class="medbox"'],
    ['<tr data-for="{{p.rx}}" data-as="r" style="border-top: 1px solid rgba(26,26,26,0.1)">', '<tr data-for="{{p.rxView}}" data-as="r" style="border-top: 1px solid rgba(26,26,26,0.1)">'],
    ['</table>\n</div>\n',
     '</table>\n</div>\n</sc-if>\n' +
     '<sc-if value="{{p.editing}}">\n' +
     '<div style="display: flex; flex-direction: column; gap: 10px">\n' +
     '<div data-for="{{p.rxEdit}}" data-as="r" class="panel" style="padding: 14px; display: flex; flex-direction: column; gap: 12px">\n' +
     '<div class="rxtop"><select id="rxm{{r.i}}" class="rxin" aria-label="Medicine {{r.num}}" onChange="{{r.setMed}}"><option data-for="{{r.opts}}" data-as="o" value="{{o.id}}" selected="{{o.on}}">{{o.n}}</option></select><button type="button" class="rxrm" aria-label="Remove medicine {{r.num}}" onClick="{{r.remove}}">Remove</button></div>\n' +
     '<div class="rxgrid">\n' +
     '<label class="rxlab"><span>Dose</span><input id="rxd{{r.i}}" class="rxin" value="{{r.dose}}" onChange="{{r.setDose}}"></label>\n' +
     '<label class="rxlab"><span>Frequency</span><input id="rxf{{r.i}}" class="rxin" value="{{r.freq}}" onChange="{{r.setFreq}}"></label>\n' +
     '<label class="rxlab"><span>Duration</span><input id="rxu{{r.i}}" class="rxin" value="{{r.dur}}" onChange="{{r.setDur}}"></label>\n' +
     '<label class="rxlab"><span>Quantity</span><input id="rxq{{r.i}}" class="rxin" value="{{r.qty}}" onChange="{{r.setQty}}"></label>\n' +
     '</div>\n</div>\n</div>\n' +
     '<button type="button" class="btn2 sm" onClick="{{addMed}}" style="margin-top: 12px">Add medicine</button>\n' +
     '</sc-if>\n'],
    // notes for the pharmacist
    ['<div class="field bt" style="min-height: 84px">{{p.notes}}</div>',
     '<sc-if value="{{p.sent}}"><div class="field bt" style="min-height: 84px">{{p.notes}}</div></sc-if>\n' +
     '<sc-if value="{{p.editing}}"><textarea id="rxnotes" class="field bt rxarea" rows="3" aria-label="Notes for the pharmacist" value="{{p.notes}}" onChange="{{setNotes}}" style="min-height: 84px"></textarea></sc-if>'],
    // state and editor methods
    ["drafts: {}, detail: false", "drafts: {}, edits: {}, errs: {}, detail: false"],
    ["  statusOf(pt) {",
     "  editFor(pt) {\n" +
     "    var e = this.state.edits[pt.id] || SugaLink.loadDraft(pt.rxId);\n" +
     "    return e || { diagnosis: pt.diagnosis === '—' ? '' : pt.diagnosis, notes: pt.notes, rx: pt.rx.map(function (r) { return Object.assign({}, r); }) };\n" +
     "  }\n" +
     "  setEdit(pt, patch) {\n" +
     "    var all = Object.assign({}, this.state.edits); all[pt.id] = Object.assign({}, this.editFor(pt), patch);\n" +
     "    var errs = Object.assign({}, this.state.errs); delete errs[pt.id];\n" +
     "    this.setState({ edits: all, errs: errs });\n" +
     "  }\n" +
     "  statusOf(pt) {"],
    ["      draftLine: sent ? 'Prescription locked after sending' : (draft ? 'Draft saved at ' + draft : 'Not saved yet')\n    });\n",
     "      draftLine: sent ? 'Prescription locked after sending' : (draft ? 'Draft saved at ' + draft : 'Not saved yet')\n    });\n" +
     "    var ed = self.editFor(pt);\n" +
     "    var products = SugaLink.products();\n" +
     "    if (sent && link) { p.diagnosis = link.rx.dx || '—'; p.rx = link.rx.meds; p.notes = link.rx.notes != null ? link.rx.notes : pt.notes; }\n" +
     "    else if (!sent) { p.diagnosis = ed.diagnosis; p.notes = ed.notes; }\n" +
     "    p.editing = !sent;\n" +
     "    p.rxView = sent ? p.rx : [];\n" +
     "    p.rxEdit = sent ? [] : ed.rx.map(function (r, i) {\n" +
     "      var upd = function (k) { return function (e) { var rx = ed.rx.slice(); rx[i] = Object.assign({}, rx[i]); rx[i][k] = e.target.value; self.setEdit(pt, { rx: rx }); }; };\n" +
     "      return Object.assign({}, r, {\n" +
     "        i: i, num: i + 1,\n" +
     "        opts: products.map(function (o) { return { id: o.id, n: o.n, on: o.id === r.med }; }),\n" +
     "        setMed: function (e) { var rx = ed.rx.slice(); rx[i] = SugaLink.rxLine(e.target.value); self.setEdit(pt, { rx: rx }); },\n" +
     "        setDose: upd('dose'), setFreq: upd('freq'), setDur: upd('dur'), setQty: upd('qty'),\n" +
     "        remove: function () { self.setEdit(pt, { rx: ed.rx.filter(function (x, j) { return j !== i; }) }); }\n" +
     "      });\n" +
     "    });\n" +
     "    if (!sent && s.errs[pt.id]) p.draftLine = s.errs[pt.id];\n"],
    ["      saveDraft: function () {\n",
     "      setDx: function (e) { self.setEdit(pt, { diagnosis: e.target.value }); },\n" +
     "      setNotes: function (e) { self.setEdit(pt, { notes: e.target.value }); },\n" +
     "      addMed: function () {\n" +
     "        var same = products.filter(function (o) { return o.category === pt.concern; })[0] || products[0];\n" +
     "        self.setEdit(pt, { rx: ed.rx.concat([SugaLink.rxLine(same.id)]) });\n" +
     "      },\n" +
     "      saveDraft: function () {\n        SugaLink.saveDraft(pt.rxId, ed);\n"],
    ["        SugaLink.sendPrescription(pt, { name: 'Dr. Ananya Rao', credentials: 'MBBS, MD', regNo: 'Not provided' });\n",
     "        var incomplete = !String(ed.diagnosis || '').trim() || !ed.rx.length || ed.rx.some(function (r) {\n" +
     "          return !r.med || ['dose', 'freq', 'dur', 'qty'].some(function (k) { return !String(r[k] || '').trim(); });\n" +
     "        });\n" +
     "        if (incomplete) {\n" +
     "          var errs = Object.assign({}, s.errs); errs[pt.id] = 'Add a diagnosis and at least one medicine, and fill in every field before sending';\n" +
     "          self.setState({ errs: errs });\n" +
     "          return;\n" +
     "        }\n" +
     "        SugaLink.sendPrescription(Object.assign({}, pt, { diagnosis: ed.diagnosis.trim(), notes: ed.notes, rx: ed.rx }), { name: 'Dr. Ananya Rao', credentials: 'MBBS, MD', regNo: 'Not provided' });\n"]
  ]);
};
