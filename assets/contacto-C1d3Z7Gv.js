import"./modulepreload-polyfill-B5Qt9EMX.js";/* empty css               */const l="https://github.com/Saintkirk/egc-ingenieria-dashboard-corporativo/issues/new";function d({category:n,title:i,description:e}){const t=new URL(l),o=String(i??"").trim(),r=String(n??"Consulta").trim(),a=String(e??"").trim();return t.searchParams.set("title",`[${r}] ${o}`),t.searchParams.set("body",`## Detalle
${a}

## Contexto
Enviado desde la página de contacto del prototipo EGC Ingeniería.

No incluyas datos personales, contraseñas ni enlaces privados de Drive.`),t.toString()}function u(n=document,i=window){const e=n.querySelector("[data-contact-form]");if(!e)return;const t=n.querySelector("[data-contact-status]"),o=n.querySelector("[data-contact-fallback]");e.addEventListener("submit",r=>{if(r.preventDefault(),!e.reportValidity())return;const a=new FormData(e),c=d({category:a.get("category"),title:a.get("title"),description:a.get("description")});o&&(o.href=c);const s=i.open("about:blank","_blank");if(!s){t&&(t.textContent="El navegador bloqueó la ventana. Usa el enlace directo a GitHub Issues; el borrador quedó preparado.");return}s.opener=null,s.location.replace(c),t&&(t.textContent="Se abrió un borrador en GitHub. Revisa el contenido allí; no se publicó automáticamente.")})}typeof document<"u"&&typeof window<"u"&&u();
