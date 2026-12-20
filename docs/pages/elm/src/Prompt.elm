module Prompt exposing (Draft, Escape, State, clear, empty, feed, line, paste, position)

{-| A find prompt has one bounded ASCII line. Non-ASCII queries belong in
the adjacent search field, where the browser handles graphemes and IMEs.
-}


type alias Draft =
    { before : String, after : String }


type Escape
    = Normal
    | Start
    | Parameters String


type alias State =
    { draft : Draft
    , older : List Draft
    , newer : List Draft
    , escape : Escape
    }


empty : State
empty =
    { draft = Draft "" "", older = [], newer = [], escape = Normal }


clear : State -> State
clear state =
    { empty | older = history state }


history : State -> List Draft
history state =
    case state.newer of
        [] ->
            state.older

        _ ->
            List.reverse (List.drop 1 (List.reverse state.newer))
                ++ [ state.draft ]
                ++ state.older


line : State -> String
line state =
    state.draft.before ++ state.draft.after


position : Int -> State -> ( Int, Int )
position columns state =
    let
        cell : Int
        cell =
            7 + String.length state.draft.before
    in
    ( cell // columns, modBy columns cell )


paste : String -> State -> State
paste chunk state =
    let
        draft : Draft
        draft =
            state.draft

        inserted : String
        inserted =
            chunk
                |> String.filter (\c -> c >= ' ' && c <= '~')
                |> String.left (64 - String.length (line state))
    in
    { state | draft = Draft (draft.before ++ inserted) draft.after, escape = Normal }



-- @big_o {"function":"Prompt.feed","id":"edit","n":"input characters","work":"bounded edits per character","model":"O(n)"}


feed : String -> State -> ( State, Maybe String )
feed chunk state =
    case String.uncons chunk of
        Nothing ->
            ( state, Nothing )

        Just ( key, rest ) ->
            if key == '\u{000D}' || key == '\n' then
                let
                    query : String
                    query =
                        line state

                    previous : List Draft
                    previous =
                        history state
                in
                ( { empty
                    | older =
                        if String.isEmpty query then
                            previous

                        else
                            List.take 16 (Draft query "" :: previous)
                  }
                , Just query
                )

            else
                feed rest (step key state)


step : Char -> State -> State
step key state =
    case state.escape of
        Normal ->
            case key of
                '\u{001B}' ->
                    { state | escape = Start }

                '\u{007F}' ->
                    move "backspace" state

                '\u{0008}' ->
                    move "backspace" state

                _ ->
                    paste (String.fromChar key) state

        Start ->
            if key == '[' || key == 'O' then
                { state | escape = Parameters "" }

            else
                { state | escape = Normal }

        Parameters digits ->
            if key >= '@' && key <= '~' then
                move (digits ++ String.fromChar key) { state | escape = Normal }

            else
                { state | escape = Parameters (String.left 10 (digits ++ String.fromChar key)) }


move : String -> State -> State
move code state =
    let
        draft : Draft
        draft =
            state.draft

        change : String -> String -> State
        change before after =
            { state | draft = Draft before after }
    in
    case code of
        "D" ->
            change (String.dropRight 1 draft.before) (String.right 1 draft.before ++ draft.after)

        "C" ->
            change (draft.before ++ String.left 1 draft.after) (String.dropLeft 1 draft.after)

        "A" ->
            case state.older of
                previous :: rest ->
                    { state | draft = previous, older = rest, newer = draft :: state.newer }

                [] ->
                    state

        "B" ->
            case state.newer of
                next :: rest ->
                    { state | draft = next, newer = rest, older = draft :: state.older }

                [] ->
                    state

        "backspace" ->
            change (String.dropRight 1 draft.before) draft.after

        "3~" ->
            change draft.before (String.dropLeft 1 draft.after)

        _ ->
            if List.member code [ "H", "1~", "7~" ] then
                change "" (line state)

            else if List.member code [ "F", "4~", "8~" ] then
                change (line state) ""

            else
                state
