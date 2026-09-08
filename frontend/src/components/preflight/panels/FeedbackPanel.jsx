// Intended location: src/components/preflight/panels/FeedbackPanel.jsx
import Drawer from '../Drawer.jsx';
import FeedbackForm from './FeedbackForm.jsx';

export default function FeedbackPanel({ isOpen, onClose }) {
  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Feedback">
      <FeedbackForm onSubmitted={onClose} />
    </Drawer>
  );
}
