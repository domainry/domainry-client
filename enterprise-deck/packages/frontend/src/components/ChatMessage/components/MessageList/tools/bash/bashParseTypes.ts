export interface CommandToken {
  text: string;
  type: 'command' | 'option' | 'argument' | 'variable' | 'operator' | 'newline' | 'whitespace';
}
