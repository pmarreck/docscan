module Archive exposing (Action(..), Archive, Row, decoder, parse, search)

import Dict exposing (Dict)
import Json.Decode as Decode exposing (Decoder)


type alias Row =
    { name : String, line : Int, section : String, text : String }


type alias Archive =
    { version : String
    , files : Dict String String
    , rows : List Row
    , base : String
    , initial : String
    , help : String
    }


decoder : Decoder Archive
decoder =
    Decode.map6 Archive
        (Decode.field "version" Decode.string)
        (Decode.field "files" (Decode.dict Decode.string))
        (Decode.field "rows"
            (Decode.list
                (Decode.map4 Row
                    (Decode.field "name" Decode.string)
                    (Decode.field "line" Decode.int)
                    (Decode.field "section" Decode.string)
                    (Decode.field "text" Decode.string)
                )
            )
        )
        (Decode.field "base" Decode.string)
        (Decode.field "initial" Decode.string)
        (Decode.field "help" Decode.string)



-- @big_o {"function":"Archive.search","id":"literal","n":"passage characters","work":"characters scanned with query capped at 64","model":"O(n)"}


search : List Row -> String -> List Row
search rows query =
    let
        term : String
        term =
            String.toLower (String.trim query)
    in
    if String.isEmpty term || String.length query > 64 then
        []

    else
        List.filter (\row -> String.contains term (String.toLower row.text)) rows


type Action
    = Find String
    | Extract String
    | Help
    | Invalid String


parse : List String -> String -> Action
parse files query =
    let
        file : String -> Action
        file path =
            case List.filter (\name -> path == name || path == "docs/pages/files/" ++ name) files of
                name :: _ ->
                    Extract name

                [] ->
                    Invalid ("Choose a sample file (" ++ String.join ", " files ++ ").")
    in
    case String.words query of
        [ "docscan", "--help" ] ->
            Help

        [ "docscan", "extract" ] ->
            Invalid "error: extract requires a file argument\nUsage: docscan extract [--markdown|--json] [--format <fmt>] <file>"

        [ "docscan", "extract", path ] ->
            file path

        [ "docscan", "extract", "--format", "md", path ] ->
            file path

        "docscan" :: _ ->
            Invalid "This demo supports docscan extract [--format md] FILE and docscan --help. Run other commands locally."

        _ ->
            Find (String.trim query)
