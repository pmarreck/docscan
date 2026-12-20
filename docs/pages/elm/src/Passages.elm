module Passages exposing (view)

import Archive exposing (Archive, Row)
import Dict
import Html exposing (Html, a, article, button, div, mark, span, strong, text)
import Html.Attributes exposing (attribute, class, href, id)
import Html.Events exposing (onClick)


view : Archive -> (Row -> msg) -> String -> List Row -> Maybe Row -> Html msg
view archive select term rows selected =
    let
        result : Row -> Html msg
        result row =
            button
                [ onClick (select row)
                , attribute "aria-pressed"
                    (if selected == Just row then
                        "true"

                     else
                        "false"
                    )
                ]
                [ text (row.name ++ ":" ++ String.fromInt row.line), span [] [ text row.section ] ]
    in
    div []
        [ div [ id "matches" ] (List.map result rows)
        , article [ attribute "aria-live" "polite" ]
            (case selected of
                Nothing ->
                    [ strong [ id "locator" ] [ text "No passage selected" ]
                    , div [ id "document" ] [ text "Try a shorter phrase or choose a sample search." ]
                    ]

                Just hit ->
                    let
                        number : String
                        number =
                            String.fromInt hit.line

                        source : String
                        source =
                            Maybe.withDefault "" (Dict.get hit.name archive.files)
                    in
                    [ div [ class "row" ]
                        [ strong [ id "locator" ] [ text (hit.name ++ " · line " ++ number) ]
                        , a [ id "source", href (archive.base ++ hit.name ++ "?plain=1#L" ++ number) ] [ text "Source ↗" ]
                        ]
                    , div [ id "document" ]
                        (String.trimRight source |> String.lines |> List.indexedMap (line term hit.line))
                    ]
            )
        ]


line : String -> Int -> Int -> String -> Html msg
line term selected index raw =
    let
        number : Html.Attribute msg
        number =
            attribute "data-line" (String.fromInt (index + 1))
    in
    if index + 1 == selected then
        let
            start : Int
            start =
                String.indexes (String.toLower term) (String.toLower raw)
                    |> List.head
                    |> Maybe.withDefault 0

            end : Int
            end =
                start + String.length term
        in
        div [ number, class "selected" ]
            [ text (String.left start raw)
            , mark [] [ text (String.slice start end raw) ]
            , text (String.dropLeft end raw)
            ]

    else
        div [ number ] [ text raw ]
