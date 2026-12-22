// The rich editor is a DOM component (a web page in a web view): tests of the note screen use a plain
// text field in its place, holding the note's Markdown. The editor's own logic has its own tests
// (tests/notes/richMarkdown.test.ts, richCommands.test.ts).
jest.mock('../src/notes/rich/richEditorLoader', () => {
  const React = require('react');
  const { Pressable, TextInput, View } = require('react-native');
  const execCalls = [];
  function RichEditor(props) {
    React.useImperativeHandle(props.ref, () => ({
      exec: (cmd, quiet) => execCalls.push([JSON.parse(cmd), quiet]),
      insertNoteLink: () => undefined,
      focus: () => props.onFocusChange?.(true),
      blur: () => props.onFocusChange?.(false),
    }));
    const link = /\]\(([^)\s]+)\)/.exec(props.value);
    return React.createElement(
      View,
      null,
      React.createElement(TextInput, {
        testID: 'rich-editor',
        onFocus: () => props.onFocusChange?.(true),
        onBlur: () => props.onFocusChange?.(false),
        multiline: true,
        value: props.value,
        editable: props.editable,
        onChangeText: props.onChange,
      }),
      // Clicking a link in the editor: the first link in the note.
      link && React.createElement(Pressable, { accessibilityLabel: 'Open first link', onPress: () => props.onOpenLink(link[1]) }),
    );
  }
  return { RichEditor, execCalls };
});
