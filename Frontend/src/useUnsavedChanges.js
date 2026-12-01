import { useEffect, useRef } from 'react';
export default function useUnsavedChanges(unsaved) {
  const approvedNav = useRef(false);
  useEffect(() => {
    if (!unsaved) return;
    const unload = (e) => {
        e.preventDefault();
        e.returnValue = '';
      },
      click = (e) => {
        const link = e.target.closest('a[href], .nav-button');
        if (link) {
          if (!window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')) {
            e.preventDefault();
            e.stopPropagation();
          } else {
            approvedNav.current = true;
            setTimeout(() => {
              approvedNav.current = false;
            }, 500);
          }
        }
      },
      hash = (e) => {
        if (approvedNav.current) {
          approvedNav.current = false;
          return;
        }
        if (!window.confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')) {
          e.stopImmediatePropagation();
          history.replaceState(null, '', e.oldURL);
        }
      };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    window.addEventListener('hashchange', hash, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
      window.removeEventListener('hashchange', hash, true);
    };
  }, [unsaved]);
}
