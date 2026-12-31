"""Split a shell command line into the simple commands it would run.

Good enough, not a shell: no variables, functions or loops. It understands
quotes, comments, pipes, redirects, here-documents and $(...), and looks inside
commands that run another one: sudo, `bash -c`, ssh, eval, `docker exec`, `x -- y`.
"""

import re

SHELLS = {"bash", "sh", "zsh", "dash", "su"}
SQL_CLIENTS = {"psql", "mysql", "mariadb", "sqlite3", "sqlcmd"}
KEYWORDS = {"then", "do", "else", "elif", "if", "while", "until", "!", "{", "time"}
WRAPPERS = {"sudo", "doas", "env", "nohup", "nice", "timeout", "xargs", "command", "exec"}
WRAPPER_VALUES = {"-u", "-g", "-s", "-I", "-d"}  # options followed by a value
# Programs worth finding behind a launcher such as `docker compose exec db`
PROGRAMS = SHELLS | SQL_CLIENTS | WRAPPERS | {
    "rm", "terraform", "tofu", "terragrunt", "kubectl", "git", "eval", "ssh"}
ASSIGNMENT = re.compile(r"^[A-Za-z_]\w*=")
HEREDOC = re.compile(r"<<(-?)[ \t]*(['\"\\]?)([\w.+-]+)['\"]?")
REDIRECT = re.compile(r"<<<|&?[<>]+[&|]?")
PLAIN = re.compile(r"[\w./:=,@%+~-]+")  # read in one go
PLAIN_QUOTED = re.compile(r'[^"\\$`]+')


def name_of(word):
    return re.split(r"[/\\]", word)[-1].lower().removesuffix(".exe")


class Command:
    """One command: its words, files it redirects to or from, and its input text."""

    def __init__(self, words=(), files=(), stdin=""):
        self.words, self.files, self.stdin = list(words), list(files), stdin

    @property
    def program(self):
        return name_of(self.words[0]) if self.words else ""

    @property
    def args(self):
        return self.words[1:]


class Parser:
    """Reads text into pipelines, each a list of Commands joined by `|`."""

    def __init__(self, text, pos=0):
        self.text, self.pos = text, pos
        self.pipelines, self.pipeline, self.command = [], [], Command()
        self.word, self.redirect, self.heredocs = None, None, []

    def add(self, text):
        self.word = (self.word or "") + text

    def end_word(self):
        if self.word is None:
            return
        if self.redirect == "<<<":
            self.command.stdin += self.word
        elif self.redirect:
            self.command.files.append(self.word)
        else:
            self.command.words.append(self.word)
        self.word = self.redirect = None

    def end_command(self):
        self.end_word()
        if self.command.words or self.command.files:
            self.pipeline.append(self.command)
            self.command = Command()

    def end_pipeline(self):
        self.end_command()
        if self.pipeline:
            self.pipelines.append(self.pipeline)
            self.pipeline = []

    def parse(self, nested=False):
        """Read to the end, or to the `)` that closes a nested $(...)."""
        text, depth = self.text, 0
        while self.pos < len(text):
            char, rest = text[self.pos], text[self.pos:self.pos + 3]
            plain = PLAIN.match(text, self.pos)
            if plain:
                self.add(plain.group())
                self.pos = plain.end()
            elif char == "'" and "'" in text[self.pos + 1:]:
                end = text.index("'", self.pos + 1)
                self.add(text[self.pos + 1:end])
                self.pos = end + 1
            elif char == '"' and self.read_quoted():
                pass
            elif self.read_expansion() or self.read_redirect():
                pass
            elif char == "#" and self.word is None:
                self.pos = (text + "\n").index("\n", self.pos)
            elif char == ")" and nested and depth == 0:
                self.pos += 1
                break
            else:
                self.pos += 1
                if char == "\n":
                    self.end_pipeline()
                    self.read_heredocs()
                elif char == "|" and rest[:2] != "||":
                    self.end_command()
                elif char in ";&|()":
                    self.end_pipeline()
                    self.pos += rest[:2] == "||"
                    depth += (char == "(") - (char == ")")
                elif char in " \t\r":
                    self.end_word()
                else:  # an unmatched quote ends up here, as an ordinary character
                    self.add(char)
        self.end_pipeline()
        return self.pipelines

    def read_expansion(self):
        """A backslash, $(...), <(...), `...` or $((...)). Works inside "..." too."""
        text, pos = self.text, self.pos
        if text[pos] == "\\":
            if text[pos + 1:pos + 2] != "\n":
                self.add(text[pos + 1:pos + 2])
            self.pos += 2
        elif text.startswith("$((", pos) and "))" in text[pos:]:
            self.pos = text.index("))", pos) + 2
            self.add("0")
        elif text[pos:pos + 2] in ("$(", "<(", ">("):
            inner = Parser(text, pos + 2)
            self.pipelines += inner.parse(nested=True)
            self.pos = inner.pos
            self.add("$()")
        elif text[pos] == "`" and "`" in text[pos + 1:]:
            self.pos = text.index("`", pos + 1) + 1
            self.pipelines += Parser(text[pos + 1:self.pos - 1]).parse()
            self.add("$()")
        else:
            return False
        return True

    def read_quoted(self, closer='"'):
        """Read "..."; False, with nothing read, if the closing quote is missing."""
        start, word = self.pos, self.word
        self.pos += len(closer)
        self.add("")
        while self.pos < len(self.text):
            plain = PLAIN_QUOTED.match(self.text, self.pos)
            if plain:
                self.add(plain.group())
                self.pos = plain.end()
            elif self.text[self.pos] == closer:
                self.pos += 1
                return True
            elif not self.read_expansion():
                self.add(self.text[self.pos])
                self.pos += 1
        self.pos, self.word = start, word
        return False

    def read_redirect(self):
        heredoc = HEREDOC.match(self.text, self.pos)
        match = heredoc or REDIRECT.match(self.text, self.pos)
        if not match:
            return False
        if self.word and self.word.isdigit():  # the 2 in 2>&1
            self.word = None
        self.end_word()
        if heredoc:
            self.heredocs.append((self.command, *heredoc.groups()))
        else:
            self.redirect = match.group()
        self.pos = match.end()
        return True

    def read_heredocs(self):
        for command, dash, quote, name in self.heredocs:
            tabs = r"\t*" if dash else ""
            end = re.compile(rf"^{tabs}{re.escape(name)}$", re.M).search(self.text, self.pos)
            if not end:
                continue  # no end marker: read the lines as commands
            body = self.text[self.pos:end.start()]
            command.stdin += body
            self.pos = end.end()
            if not quote:  # the shell runs any $(...) in the body
                inner = Parser(body)
                inner.read_quoted(closer="")
                self.pipelines += inner.pipelines
        self.heredocs = []


def unwrap(words):
    """Drop VAR=x, `if`, and wrappers such as `sudo -u me` from the front."""
    words, wrapped = list(words), False
    while words:
        if name_of(words[0]) in WRAPPERS:
            wrapped = True
        elif wrapped and words[0] in WRAPPER_VALUES:
            words.pop(0)
        elif not (ASSIGNMENT.match(words[0]) or words[0] in KEYWORDS or wrapped
                  and re.match(r"-|\d+[smhd]?$", words[0])):
            break
        if words:
            words.pop(0)
    return words


def launched(command):
    """The command behind `x -- cmd` or `x exec|run ... cmd`, if we know cmd."""
    args = command.args
    if command.program in ("echo", "printf"):
        return []
    if "--" in args:
        after = args[args.index("--") + 1:]
        return after if after and name_of(after[0]) in PROGRAMS else []
    start = next((i for i, a in enumerate(args) if a in ("exec", "run")), len(args))
    for i, word in enumerate(args[start + 1:], start + 1):
        if name_of(word) in PROGRAMS:
            return args[i:]
    return []


def script_in(command, piped):
    """Shell text that `bash -c`, eval or ssh runs, and the input that text gets."""
    args = command.args
    if command.program in SHELLS:
        for flag, value in zip(args, args[1:]):
            if re.match(r"^-[a-z]*c$", flag):
                return value, piped
        return piped, ""
    if command.program == "eval":
        return " ".join(args), piped
    if command.program == "ssh":
        while args and args[0].startswith("-"):
            args = args[2:] if re.match(r"-[bceilopDEFIJLRSW]$", args[0]) else args[1:]
        remote = " ".join(args[1:])  # args[0] is the host
        return (remote, piped) if remote else (piped, "")
    return "", ""


def pipelines(text, stdin="", depth=0):
    """Every pipeline in the text, including those inside other commands."""
    found = Parser(text).parse() if depth < 5 else []
    if found:
        found[-1][0].stdin += stdin
    result = []
    for pipeline in found:
        piped, scripts, todo = "\n".join(c.stdin for c in pipeline), [], list(pipeline)
        result.append(todo)
        for command in todo:  # grows while we read it
            command.words = unwrap(command.words)
            script, script_stdin = script_in(command, piped)
            if script:
                scripts.append((script, script_stdin))
                command.words = command.words[:1]
            elif launched(command):
                todo.append(Command(launched(command)))
        for script, script_stdin in scripts:
            result += pipelines(script, script_stdin, depth + 1)
    return result


def from_powershell(text):
    """Close enough to read PowerShell with the same parser."""
    return text.replace("`\n", " ").replace("`", "").replace("\\", "/")
