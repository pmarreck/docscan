module Prompt exposing (State, clear, empty, feed, line, paste, position)

{-| The find prompt accepts a single short ASCII query. The adjacent field
handles Unicode with the browser's own grapheme and IME support.
-}

import LineEditor


type alias State =
    LineEditor.Editor


empty : State
empty =
    LineEditor.init { limit = 64, historyLimit = 16 }


clear : State -> State
clear state =
    -- Running a preset clears the visible draft but keeps terminal history.
    LineEditor.feed ("\u{001B}[F" ++ String.repeat (String.length (line state)) "\u{007F}") state
        |> Tuple.first


line : State -> String
line state =
    (LineEditor.snapshot state).text


position : Int -> State -> ( Int, Int )
position columns state =
    let
        cell : { row : Int, column : Int }
        cell =
            LineEditor.position { columns = columns, prefix = 7 } state
    in
    ( cell.row, cell.column )


paste : String -> State -> State
paste =
    LineEditor.paste


feed : String -> State -> ( State, Maybe String )
feed chunk state =
    LineEditor.feed chunk state |> Tuple.mapSecond List.head
