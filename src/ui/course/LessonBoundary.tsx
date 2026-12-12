// Keeps a lesson the UI cannot display from taking the app down: whatever throws while rendering
// the children is shown as a message in their place, and the rest of the app keeps working.
import { Component, type ReactNode } from 'react';

interface Props {
  /** What could not be shown, e.g. "Lesson 2.3, step Run". */
  what: string;
  children: ReactNode;
}

export class LessonBoundary extends Component<Props, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.warn(`${this.props.what} could not be shown:`, error);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="call broken" role="alert">
        <h3>{this.props.what} can’t be shown</h3>
        <p className="small">
          The app could not display this part of the lesson. The other steps, the editor and the C64
          still work. Please report it with this message:
        </p>
        <pre className="small">{error.message}</pre>
      </div>
    );
  }
}
