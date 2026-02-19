.[].root |= "/wordpress"
| ( .[].functions | select( . == [] ) ) |= empty
| ( .[].classes | select( . == [] ) ) |= empty
