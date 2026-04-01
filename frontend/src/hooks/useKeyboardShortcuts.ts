import { useEffect } from 'react';

export function useKeyboardShortcuts(actions: {
    onMoveUp?: () => void;
    onMoveDown?: () => void;
    onOpen?: () => void;
    onClose?: () => void;
}) {
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Don't trigger if user is typing in an input
            if (
                document.activeElement?.tagName === 'INPUT' ||
                document.activeElement?.tagName === 'TEXTAREA'
            ) {
                return;
            }

            switch (e.key) {
                case 'j':
                    actions.onMoveDown?.();
                    break;
                case 'k':
                    actions.onMoveUp?.();
                    break;
                case 'Enter':
                    actions.onOpen?.();
                    break;
                case 'c':
                    actions.onClose?.();
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [actions]);
}
