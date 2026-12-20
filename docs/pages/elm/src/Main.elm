port module Main exposing (Model, Msg, main)

import Archive exposing (Action(..), Archive, Row)
import Browser
import Dict
import Html exposing (Html, b, button, div, form, h2, input, p, pre, section, span, text)
import Html.Attributes exposing (attribute, class, id, maxlength, placeholder, type_, value)
import Html.Events exposing (on, onClick, onInput, onSubmit)
import Json.Decode as Decode
import Json.Encode as Encode
import Passages
import Prompt


port extract : { request : Int, name : String } -> Cmd msg


port extracted : (Decode.Value -> msg) -> Sub msg


type Model
    = Unavailable
    | Ready Session


type alias Session =
    { archive : Archive
    , field : String
    , output : Output
    , prompt : Prompt.State
    , columns : Maybe Int
    , serial : Int
    }


type Output
    = Editing
    | Found String (List Row) (Maybe Row)
    | Running Int
    | Completed String
    | Failure String


type Msg
    = Edit String
    | Run String
    | Reset
    | Select Row
    | Terminal Decode.Value
    | Reply Decode.Value


main : Program Decode.Value Model Msg
main =
    Browser.element
        { init = init
        , view = view
        , update = update
        , subscriptions = always (extracted Reply)
        }


init : Decode.Value -> ( Model, Cmd Msg )
init flags =
    case Decode.decodeValue Archive.decoder flags of
        Err _ ->
            ( Unavailable, Cmd.none )

        Ok archive ->
            run archive.initial
                { archive = archive
                , field = ""
                , output = Editing
                , prompt = Prompt.empty
                , columns = Just 32
                , serial = 0
                }


run : String -> Session -> ( Model, Cmd Msg )
run query session =
    let
        finish : Output -> ( Model, Cmd Msg )
        finish output =
            ( Ready { session | field = String.trim query, output = output }, Cmd.none )
    in
    case Archive.parse (Dict.keys session.archive.files) query of
        Invalid reason ->
            finish (Failure reason)

        Help ->
            finish (Completed session.archive.help)

        Extract name ->
            let
                request : Int
                request =
                    session.serial + 1
            in
            ( Ready { session | field = query, serial = request, output = Running request }
            , extract { request = request, name = name }
            )

        Find term ->
            let
                rows : List Row
                rows =
                    Archive.search session.archive.rows term
            in
            finish (Found term rows (List.head rows))


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
    case model of
        Unavailable ->
            ( model, Cmd.none )

        Ready session ->
            case msg of
                Edit field ->
                    ( Ready { session | field = field, output = Editing }, Cmd.none )

                Run query ->
                    run query { session | prompt = Prompt.clear session.prompt }

                Reset ->
                    run session.archive.initial { session | prompt = Prompt.empty }

                Select row ->
                    case session.output of
                        Found term rows _ ->
                            ( Ready { session | output = Found term rows (Just row) }, Cmd.none )

                        _ ->
                            ( model, Cmd.none )

                Terminal payload ->
                    terminal payload session

                Reply payload ->
                    case session.output of
                        Running request ->
                            let
                                finish : Output -> ( Model, Cmd Msg )
                                finish output =
                                    ( Ready { session | output = output }, Cmd.none )
                            in
                            case Decode.decodeValue (Decode.field "request" Decode.int) payload of
                                Ok serial ->
                                    if request == serial then
                                        case Decode.decodeValue (Decode.field "output" Decode.string) payload of
                                            Ok output ->
                                                finish (Completed output)

                                            Err _ ->
                                                finish (Failure "WASM could not extract the sample.")

                                    else
                                        ( model, Cmd.none )

                                Err _ ->
                                    finish (Failure "Invalid response from the parser.")

                        _ ->
                            ( model, Cmd.none )


terminal : Decode.Value -> Session -> ( Model, Cmd Msg )
terminal payload session =
    let
        event : String -> Decode.Decoder ( Session, Maybe String )
        event kind =
            case kind of
                "resize" ->
                    Decode.field "columns" Decode.int
                        |> Decode.andThen
                            (\columns ->
                                if columns >= 20 && columns <= 512 then
                                    Decode.succeed ( { session | columns = Just columns }, Nothing )

                                else
                                    Decode.fail "Invalid terminal width"
                            )

                "paste" ->
                    Decode.map (\data -> ( { session | prompt = Prompt.paste data session.prompt }, Nothing ))
                        (Decode.field "data" Decode.string)

                "keys" ->
                    Decode.map
                        (\data ->
                            let
                                ( newPrompt, submitted ) =
                                    Prompt.feed data session.prompt
                            in
                            ( { session | prompt = newPrompt }, submitted )
                        )
                        (Decode.field "data" Decode.string)

                _ ->
                    Decode.fail "Terminal unavailable"
    in
    case Decode.decodeValue (Decode.field "tag" Decode.string |> Decode.andThen event) payload of
        Ok ( next, Just query ) ->
            run query next

        Ok ( next, Nothing ) ->
            ( Ready next, Cmd.none )

        Err _ ->
            ( Ready { session | columns = Nothing }, Cmd.none )


view : Model -> Html Msg
view model =
    case model of
        Unavailable ->
            p [ attribute "role" "alert" ] [ text "WASM unavailable. The example below is static." ]

        Ready session ->
            div [ class "workspace live" ]
                [ section [ class "panel", attribute "aria-label" "Search" ]
                    [ heading "01 / Search" "state" ("docscan " ++ session.archive.version ++ " · WASM")
                    , h2 [] [ text "Lantern Reef archive" ]
                    , p [] [ text "Search three fictional Markdown files for a literal phrase, ignoring case. No uploads, index or embedding model." ]
                    , form [ id "search", onSubmit (Run session.field) ]
                        [ input
                            [ type_ "search"
                            , id "phrase"
                            , maxlength 64
                            , value session.field
                            , attribute "aria-label" "Phrase or docscan command"
                            , placeholder "Phrase or command"
                            , attribute "autocomplete" "off"
                            , attribute "spellcheck" "false"
                            , onInput Edit
                            ]
                            []
                        , button [ type_ "submit" ] [ text "Run" ]
                        ]
                    , div [ class "choices" ]
                        [ preset session.archive.initial session.archive.initial
                        , preset "fog" "fog"
                        , preset "lantern" "lantern"
                        , preset "Extract" "docscan extract docs/pages/files/ferry.md"
                        , preset "Help" "docscan --help"
                        , button [ id "reset", onClick Reset ] [ text "Reset" ]
                        ]
                    , promptView session
                    , p [ class "syntax" ]
                        [ text "Try "
                        , Html.code [] [ text "docscan extract [--format md] FILE" ]
                        , text (" with " ++ String.join ", " (Dict.keys session.archive.files) ++ ".")
                        ]
                    ]
                , results session
                ]


heading : String -> String -> String -> Html Msg
heading label name status =
    div [ class "row" ]
        [ span [ class "tag" ] [ text label ]
        , span [ id name, attribute "role" "status" ] [ text status ]
        ]


preset : String -> String -> Html Msg
preset label query =
    button [ attribute "data-query" query, onClick (Run query) ] [ text label ]


promptView : Session -> Html Msg
promptView session =
    case session.columns of
        Nothing ->
            p [ id "hint" ] [ text "Terminal unavailable. Use the field above." ]

        Just columns ->
            let
                ( row, column ) =
                    Prompt.position columns session.prompt

                frame : String
                frame =
                    Encode.object
                        [ ( "line", Encode.string (Prompt.line session.prompt) )
                        , ( "columns", Encode.int columns )
                        , ( "row", Encode.int row )
                        , ( "column", Encode.int column )
                        ]
                        |> Encode.encode 0
            in
            div []
                [ p [ id "hint" ] [ text "Or type at ", b [] [ text "find >" ], text " and press Enter. Use ↑ for history." ]
                , Html.node "docscan-prompt"
                    [ id "tty"
                    , attribute "data-frame" frame
                    , attribute "aria-label" "Find prompt"
                    , on "terminal" (Decode.map Terminal (Decode.field "detail" Decode.value))
                    ]
                    []
                ]


results : Session -> Html Msg
results session =
    let
        paper : String -> String -> Html Msg -> Html Msg
        paper title status content =
            section [ class "paper", attribute "aria-label" "Results" ]
                [ heading ("02 / " ++ title) "count" status, content ]

        command : String -> String -> Html Msg
        command status output =
            paper "Output"
                status
                (div []
                    [ pre [] [ text ("$ " ++ session.field) ]
                    , pre [ id "document", attribute "aria-live" "polite" ] [ text output ]
                    ]
                )
    in
    case session.output of
        Editing ->
            paper "Passages" "Ready" (p [] [ text "Press Enter to run your query." ])

        Found term rows current ->
            let
                status : String
                status =
                    if String.isEmpty term then
                        "Enter a word or phrase."

                    else
                        String.fromInt (List.length rows)
                            ++ (if List.length rows == 1 then
                                    " match"

                                else
                                    " matches"
                               )
                            ++ " for “"
                            ++ term
                            ++ "”"
            in
            paper "Passages" status (Passages.view session.archive Select term rows current)

        Running _ ->
            command "Extracting…" ""

        Completed output ->
            command "Exit 0" output

        Failure reason ->
            command "Exit 1" reason
