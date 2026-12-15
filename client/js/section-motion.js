const EXCLUDED_SELECTOR = '.motion-section, .section-heading, .sr-only, [role="status"], footer, .demo-maintenance, .acceso-denegado, [hidden], script, noscript';

export const sectionLabel = element => {
  if (element.id === 'resultado-revision') return 'Resultado de la revisión';
  if (element.id === 'detalle-selector') return 'Sitios disponibles';
  if (element.matches('.kpis')) return 'Estados del sitio';
  if (element.matches('.ops-summary')) return 'Resumen operativo';
  if (element.matches('.workflow-overview')) return 'Flujo de operación';
  if (element.matches('.filtros')) return element.querySelector?.('[data-review-count]') ? 'Resumen de bandeja' : 'Filtros y acciones';
  if (element.matches('table')) return element.querySelector?.('[data-review-queue]') ? 'Expedientes en revisión' : 'Sitios en seguimiento';
  if (element.matches('.work-hero')) return 'Resumen del rol';
  if (element.matches('.work-guidance')) return 'Guía de trabajo';
  if (element.matches('.work-list')) return 'Trabajo asignado';
  if (element.querySelector?.('#detalle-pasos')) return 'Progreso del sitio';
  if (element.querySelector?.('#detalle-datos')) return 'Ficha operativa e historial';
  return element.querySelector?.('h2, h3, b')?.textContent?.trim() || 'Sección';
};

export const sectionTargets = main => [...main.children].filter(element =>
  !element.matches(EXCLUDED_SELECTOR)
);

export function initSectionMotion() {
  document.querySelectorAll('main.content').forEach(main => {
    sectionTargets(main).forEach((element, index) => {
      const wrapper = document.createElement('section');
      wrapper.className = 'motion-section';
      wrapper.dataset.motionIndex = String(index);

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'section-toggle';
      toggle.setAttribute('aria-expanded', 'true');

      const titleSpan = document.createElement('span');
      titleSpan.textContent = sectionLabel(element);
      const iconSpan = document.createElement('span');
      iconSpan.className = 'section-toggle-icon';
      iconSpan.setAttribute('aria-hidden', 'true');
      iconSpan.textContent = '+';
      toggle.append(titleSpan, iconSpan);

      const body = document.createElement('div');
      body.className = 'motion-section-body';
      wrapper.append(toggle, body);
      main.replaceChild(wrapper, element);
      body.append(element);

      toggle.addEventListener('click', () => {
        const open = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!open));
        wrapper.classList.toggle('is-collapsed', open);
      });
    });
  });
}
