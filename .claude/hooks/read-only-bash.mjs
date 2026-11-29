// A PreToolUse hook for the reviewer subagent: its Bash may only run commands that read.
// A subagent's tool list can't limit Bash to some commands, so this hook does. Every command in a
// pipeline or list must be on the allowlist below, with no flag that writes, and nothing may be
// redirected into a file or run through command substitution, where any program could hide.

const READ_ONLY = new Set(['cat', 'head', 'tail', 'grep', 'ls', 'wc', 'pwd', 'diff', 'file', 'stat', 'cd'])

const GIT_READ_ONLY = new Set([
  'diff',
  'log',
  'show',
  'grep',
  'status',
  'blame',
  'shortlog',
  'rev-parse',
  'merge-base',
  'ls-files',
  'ls-tree',
  'cat-file',
  'describe',
  'name-rev',
  'rev-list',
])
const GIT_WRITING_FLAG = /^(--output(=|$)|-O|--open-files-in-pager)/ // git diff --output writes a file; git grep -O runs a program.
const GIT_BRANCH_LISTING = new Set(['--show-current', '--list', '-a', '-r', '-v', '-vv', '--all', '--remotes'])
const FIND_WRITING_FLAG = /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/
const SORT_WRITING_FLAG = /^(-[^-]*o|--output)/ // -o, alone or among other short flags.
const HARMLESS_TARGET = new Set(['/dev/null', '&1', '&2'])

class Refused extends Error {}

/** Splits a command line into commands of words, the way a shell would, refusing what could run or write anything. */
function parse(line) {
  const commands = [[]]
  let word = null
  let quote = null
  const endWord = () => {
    if (word !== null) commands.at(-1).push(word)
    word = null
  }
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (quote === "'") {
      if (char === "'") quote = null
      else word += char
      continue
    }
    if (char === '`' || (char === '$' && line[i + 1] === '(')) throw new Refused('command substitution')
    if (char === '\\') {
      word = (word ?? '') + (line[++i] ?? '')
      continue
    }
    if (quote === '"') {
      if (char === '"') quote = null
      else word += char
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      word ??= ''
    } else if ((char === '<' || char === '>') && line[i + 1] === '(') {
      throw new Refused('process substitution')
    } else if (char === '<') {
      endWord() // What follows is a file to read, kept as a word.
    } else if (char === '>') {
      i = redirectEnd(line, i, word)
      word = null
    } else if (/[|&;\n]/.test(char)) {
      if (char === '&' && line[i + 1] === '>') continue // &>/dev/null, read as a redirect next.
      endWord()
      commands.push([])
    } else if (/\s/.test(char)) {
      endWord()
    } else {
      word = (word ?? '') + char
    }
  }
  if (quote) throw new Refused('an unclosed quote')
  endWord()
  return commands.filter((words) => words.length > 0)
}

/** Where a redirect such as 2>/dev/null ends. Only /dev/null and the other output streams are allowed. */
function redirectEnd(line, start, fileDescriptor) {
  if (fileDescriptor !== null && !/^[0-9]$/.test(fileDescriptor)) throw new Refused('a redirect into a file')
  const rest = line.slice(start + 1).replace(/^>/, '')
  const target = rest.match(/^\s*(&[0-9]|[^\s|&;<>]+)/)
  if (!target || !HARMLESS_TARGET.has(target[1])) throw new Refused('a redirect into a file')
  return start + (line.length - start - 1 - rest.length) + target[0].length
}

function refusesGit(args) {
  const [subcommand, ...rest] = args
  if (subcommand === 'branch') return !rest.every((arg) => GIT_BRANCH_LISTING.has(arg)) && 'git branch, except to list'
  if (!GIT_READ_ONLY.has(subcommand)) return `git ${subcommand ?? 'without a subcommand'}`
  return rest.some((arg) => GIT_WRITING_FLAG.test(arg)) && `git ${subcommand} with a flag that writes or runs a program`
}

/** Why one command isn't allowed, or false if it only reads. */
function refuses([program, ...args]) {
  if (program === 'git') return refusesGit(args)
  if (program === 'find') return args.some((arg) => FIND_WRITING_FLAG.test(arg)) && 'find with a flag that writes or runs a program'
  if (program === 'sort') return args.some((arg) => SORT_WRITING_FLAG.test(arg)) && 'sort with -o'
  return !READ_ONLY.has(program) && program
}

function blockedBecause(command) {
  try {
    for (const words of parse(command)) {
      const reason = refuses(words)
      if (reason) return reason
    }
    return false
  } catch (error) {
    if (error instanceof Refused) return error.message
    throw error
  }
}

function deny(reason) {
  const output = { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason }
  console.log(JSON.stringify({ hookSpecificOutput: output }))
}

let stdin = ''
for await (const chunk of process.stdin) stdin += chunk
try {
  const { tool_input: input = {} } = JSON.parse(stdin)
  const reason = blockedBecause(String(input.command ?? ''))
  if (reason) {
    deny(
      `The reviewer may only run commands that read, and this one has ${reason}. ` +
        'Allowed: git diff, log, show, grep, status, blame and other git commands that read; ' +
        'cat, head, tail, grep, ls, wc, diff, find and sort, joined with pipes, && or ;, ' +
        'and redirects only to /dev/null. Use the Read, Grep and Glob tools for the rest.',
    )
  }
} catch (error) {
  deny(`The reviewer's read-only guard couldn't read this command, so it is stopped to be safe: ${error.message}`)
}
