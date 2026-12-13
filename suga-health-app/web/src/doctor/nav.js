// Lets the doctor pages' own logic move between pages without a full reload.
let navigateFn = (to) => { window.location.href = to; };
export const setNavigate = (fn) => { navigateFn = fn; };
export const nav = (to) => navigateFn(to);
