"""Split a shell command line into simple commands. Good enough, not a shell."""

import shlex

SEPARATORS = set(";|&()\n")


def segments(command):
    """Return a list of word lists, one per simple command."""
    command = command.replace("\\\n", " ").replace("`", ";")
    lexer = shlex.shlex(command, posix=True, punctuation_chars="();<>|&\n")
    lexer.whitespace = " \t\r"
    lexer.whitespace_split = True
    lexer.commenters = ""
    try:
        words = list(lexer)
    except ValueError:  # unbalanced quotes, for example in a heredoc
        words = command.replace("\n", " ; ").split()

    result, current = [], []
    for word in words:
        if word and set(word) <= SEPARATORS:
            result.append(current)
            current = []
        else:
            current.append(word)
    result.append(current)
    return [segment for segment in result if segment]
